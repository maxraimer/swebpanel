// Runs a login shell in a pseudo-terminal, as the panel user who opened it (or, with a ticket, as another account). python3's pty module:
// no native Node module to build. stdin goes to the terminal, its output to stdout; fd 3 takes
// control lines ({"cols":…,"rows":…}). Arguments: login, cols, rows, starting directory.
export const ptyScript = String.raw`
import fcntl, json, os, pty, pwd, select, signal, struct, sys, termios

login, cols, rows, cwd = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
user = pwd.getpwnam(login)

def winsize(fd, cols, rows):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))

pid, fd = pty.fork()
if pid == 0:
    try:
        if os.geteuid() == 0:
            os.initgroups(login, user.pw_gid)
            os.setgid(user.pw_gid)
            os.setuid(user.pw_uid)
        elif os.geteuid() != user.pw_uid:
            # Not root (a development run): sudo switches, asking the user for their own password.
            os.execve('/usr/bin/sudo', ['sudo', '-i', '-u', login], {'TERM': 'xterm-256color', 'LANG': 'C.UTF-8', 'PATH': '/usr/sbin:/usr/bin:/sbin:/bin'})
        try:
            os.chdir(cwd)
        except OSError:
            os.chdir(user.pw_dir)
        env = {
            'TERM': 'xterm-256color', 'COLORTERM': 'truecolor', 'LANG': 'C.UTF-8',
            'HOME': user.pw_dir, 'USER': login, 'LOGNAME': login, 'SHELL': user.pw_shell,
            'PATH': '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games',
        }
        shell = user.pw_shell
        os.execve(shell, ['-' + os.path.basename(shell)], env)
    except Exception as error:
        os.write(2, ('Cannot start the shell: %s\r\n' % error).encode())
        os._exit(1)

winsize(fd, cols, rows)
control = b''
inputs = [0, 3, fd]
try:
    while True:
        ready, _, _ = select.select(inputs, [], [])
        if fd in ready:
            try:
                data = os.read(fd, 65536)
            except OSError:
                break
            if not data:
                break
            os.write(1, data)
        if 0 in ready:
            data = os.read(0, 65536)
            if not data:
                break
            os.write(fd, data)
        if 3 in ready:
            data = os.read(3, 4096)
            if not data:
                inputs.remove(3)
                continue
            control += data
            while b'\n' in control:
                line, control = control.split(b'\n', 1)
                size = json.loads(line)
                winsize(fd, max(2, min(500, int(size['cols']))), max(2, min(300, int(size['rows']))))
                os.kill(pid, signal.SIGWINCH)
finally:
    try:
        os.kill(pid, signal.SIGHUP)
    except OSError:
        pass
    os.waitpid(pid, 0)
`;
