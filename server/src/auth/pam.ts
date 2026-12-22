import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { CommandRunner } from '../system/command-runner.js';

// Checks a Linux password through PAM (pam_authenticate + pam_acct_mgmt) with libpam via Python's
// ctypes: no native Node module to build, and python3 is on every Ubuntu. The login and password go
// through stdin, never through arguments (those are visible in `ps`).
// Exit codes: 0 — ok, 1 — wrong login or password, 2 — account locked or expired, 3 — PAM error.
const script = String.raw`
import ctypes, ctypes.util, json, sys
data = json.loads(sys.stdin.read())
pam = ctypes.CDLL(ctypes.util.find_library('pam'))
libc = ctypes.CDLL(ctypes.util.find_library('c'))
libc.calloc.restype = ctypes.c_void_p
libc.strdup.restype = ctypes.c_void_p
libc.strdup.argtypes = [ctypes.c_char_p]

class Message(ctypes.Structure):
    _fields_ = [('style', ctypes.c_int), ('msg', ctypes.c_char_p)]

class Response(ctypes.Structure):
    _fields_ = [('resp', ctypes.c_void_p), ('retcode', ctypes.c_int)]

CONV = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int, ctypes.POINTER(ctypes.POINTER(Message)), ctypes.POINTER(ctypes.POINTER(Response)), ctypes.c_void_p)

class Conv(ctypes.Structure):
    _fields_ = [('conv', CONV), ('appdata', ctypes.c_void_p)]

password = data['password'].encode()

def converse(count, messages, responses, _):
    address = libc.calloc(count, ctypes.sizeof(Response))
    responses[0] = ctypes.cast(address, ctypes.POINTER(Response))
    for i in range(count):
        if messages[i].contents.style == 1:  # PAM_PROMPT_ECHO_OFF
            responses[0][i].resp = libc.strdup(password)
    return 0

handle = ctypes.c_void_p()
conv = Conv(CONV(converse), None)
pam.pam_start.argtypes = [ctypes.c_char_p, ctypes.c_char_p, ctypes.POINTER(Conv), ctypes.POINTER(ctypes.c_void_p)]
if pam.pam_start(data['service'].encode(), data['login'].encode(), ctypes.byref(conv), ctypes.byref(handle)) != 0:
    sys.exit(3)
code = pam.pam_authenticate(handle, 0)
if code == 0:
    code = pam.pam_acct_mgmt(handle, 0)
    result = 0 if code == 0 else 2
else:
    result = 1
pam.pam_end(handle, code)
sys.exit(result)
`;

export type PamResult = 'ok' | 'invalid' | 'locked';

@Injectable()
export class PamAuthenticator {
	private readonly logger = new Logger(PamAuthenticator.name);

	constructor(private readonly runner: CommandRunner, private readonly config: ConfigService<Env, true>) {}

	async check(login: string, password: string): Promise<PamResult> {
		const input = JSON.stringify({ service: this.config.get('PAM_SERVICE', { infer: true }), login, password });
		const { exitCode } = await this.runner.run('python3', ['-I', '-c', script], { input, okExitCodes: [1, 2, 3], timeoutMs: 15_000 });
		if (exitCode === 3) {
			this.logger.error('PAM could not start: check the PAM service file');
		}
		return exitCode === 0 ? 'ok' : exitCode === 2 ? 'locked' : 'invalid';
	}
}
