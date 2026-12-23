// Only the local Vite server exposes the second API.
export const multiWorkspace = import.meta.env.DEV && import.meta.env.VITE_LOCAL_WORKSPACES === '1'
export const workspaceBase = multiWorkspace && /^\/demo(?:\/|$)/.test(globalThis.location?.pathname ?? '') ? '/demo' : ''
