/** Fails early with advice, rather than letting every account test time out. */
export default async function setup() {
  const res = await fetch('http://127.0.0.1:54321/functions/v1/api/sync', {
    method: 'POST',
    body: '{}',
  }).catch(() => null);
  if (res?.status !== 401)
    throw new Error(
      `The local Supabase isn't ready (${res ? `status ${res.status}` : 'no answer'}). Start Docker, then run: npm run db`,
    );
}
