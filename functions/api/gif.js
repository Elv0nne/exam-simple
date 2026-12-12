const ALLOWED_CATS = new Set(["happy", "thumbsup", "smile", "baka", "cry"]);

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cat = url.searchParams.get("cat") || "happy";
  const safeCat = ALLOWED_CATS.has(cat) ? cat : "happy";

  // 1. Try nekos.best from Cloudflare Edge (no browser CORS!)
  try {
    const res = await fetch(`https://nekos.best/api/v2/${safeCat}`, {
      headers: { "User-Agent": "PrivateExams/1.0 (https://privatexams.pages.dev)" }
    });
    if (res.ok) {
      const data = await res.json();
      const gifUrl = data?.results?.[0]?.url;
      if (gifUrl) {
        return Response.redirect(gifUrl, 302);
      }
    }
  } catch {
    // try fallback API
  }

  // 2. Fallback to otakugifs.xyz
  const otakuMap = {
    happy: "happy",
    thumbsup: "thumbsup",
    smile: "smile",
    baka: "mad",
    cry: "cry"
  };
  try {
    const res2 = await fetch(`https://api.otakugifs.xyz/gif?reaction=${otakuMap[safeCat] || "happy"}&format=gif`);
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2?.url) {
        return Response.redirect(data2.url, 302);
      }
    }
  } catch {
    // fall through
  }

  return new Response("GIF unavailable", { status: 502 });
}
