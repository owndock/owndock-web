function origin(input: string) {
  if (!/^https:\/\/[a-z\d.-]+(?::\d{1,5})?\/?$/i.test(input)) return null
  try {
    const url = new URL(input)
    return url.hostname === 'localhost' || url.hostname.startsWith('127.') || url.hostname === '0.0.0.0' ? null : url.origin
  } catch {
    return null
  }
}

// Prompt outside shell history. Never interpolate the enrollment secret.
export function enrollmentCommand(api: string, control: string) {
  const endpoint = origin(api.trim())
  const agent = origin(control.trim())
  if (!endpoint || !agent) return null
  return `sudo bash -ec '
umask 077
./owndock-agentctl install
token=$(mktemp /root/owndock-token.XXXXXXXX)
trap "rm -f -- $token" EXIT
read -rsp "Token: " value </dev/tty
echo
test -n "$value"
printf %s "$value" > "$token"
unset value
owndock-agentctl enroll --enrollment-endpoint ${endpoint}/api/v1/agent/enrollments:exchange --control-endpoint ${agent}/api/v1/agent/connect --token-file "$token"
'`
}
