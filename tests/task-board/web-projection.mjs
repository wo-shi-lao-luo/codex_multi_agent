// Legacy text/projection unit probes hoist the app closure only inside their isolated VM.
// They do not test browser authorization; shared capability tests use the unmodified source.
export function legacyProjectionSource(source) {
  return "window.location = { pathname: '/', hash: '' };\n" + source.replaceAll('\r\n', '\n')
    .replace('(() => {\n', '').replace(/\}\)\(\);\s*$/, '');
}
