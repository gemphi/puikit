// Phione, as Phiora asks it: the Rust service beside it (phikit crates/phione) that keeps the apps' crash reports and
// makes and checks the codes people sign in with. It listens at PHI_PHIONE (http://127.0.0.1:4320 on the server, where
// it shares Phiora's network) and answers only the word PHI_MAIL_KEY. Unset, there is no Phione: `at` is empty.
export function phioneFromEnv(env = process.env, fetchImpl = fetch) {
  const at = String(env.PHI_PHIONE || '').replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json', ...(env.PHI_MAIL_KEY ? { authorization: 'Bearer ' + env.PHI_MAIL_KEY } : {}) };
  /** Ask Phione: its status and what it said; status 0 when it did not answer. */
  const ask = async (method, path, body) => {
    const r = await fetchImpl(at + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).catch(() => null);
    return { status: r?.status ?? 0, ok: !!r?.ok, body: r ? await r.json().catch(() => ({})) : {} };
  };
  return { at, ask };
}
