const url = new URL(process.env.PUBLIC_API_ORIGIN);
if (
  url.protocol !== "https:" ||
  url.username ||
  url.password ||
  url.pathname !== "/" ||
  url.search ||
  url.hash
)
  throw Error(
    "PUBLIC_API_ORIGIN deve ser uma origem HTTPS pública, sem caminho ou credencial.",
  );
const origin = "https://" + process.env.GITHUB_REPOSITORY_OWNER + ".github.io";
const res = await fetch(url.origin + "/api/public/archive", {
  headers: { Origin: origin },
  redirect: "error",
  signal: AbortSignal.timeout(12000),
});
if (!res.ok || res.headers.get("access-control-allow-origin") !== origin)
  throw Error("A API de leitura ou o CORS da origem Pages falhou.");
const data = await res.json();
if (!Array.isArray(data.posts) || !data.design)
  throw Error("Resposta pública inválida.");
const auth = await fetch(url.origin + "/api/private/workspace", {
  redirect: "error",
  signal: AbortSignal.timeout(12000),
});
if (auth.status !== 401)
  throw Error("A autorização do ateliê precisa ser verificada.");
