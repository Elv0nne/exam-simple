const ALLOWED_CATS = new Set(["happy", "thumbsup", "smile", "baka", "cry"]);

async function proxyGif(gifUrl) {
  const imgRes = await fetch(gifUrl, {
    headers: { "User-Agent": "PrivateExams/1.0 (https://privatexams.pages.dev)" }
  });
  if (!imgRes.ok) return null;
  return new Response(imgRes.body, {
    status: 200,
    headers: {
      "Content-Type": imgRes.headers.get("Content-Type") || "image/gif",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cat = url.searchParams.get("cat") || "happy";
  const safeCat = ALLOWED_CATS.has(cat) ? cat : "happy";

  // 1. Try nekos.best and proxy bytes directly from same-origin
  try {
    const res = await fetch(`https://nekos.best/api/v2/${safeCat}`, {
      headers: { "User-Agent": "PrivateExams/1.0 (https://privatexams.pages.dev)" }
    });
    if (res.ok) {
      const data = await res.json();
      const gifUrl = data?.results?.[0]?.url;
      if (gifUrl) {
        const proxied = await proxyGif(gifUrl);
        if (proxied) return proxied;
      }
    }
  } catch {
    // try fallback API
  }

  // 2. Fallback to otakugifs.xyz and proxy bytes directly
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
        const proxied2 = await proxyGif(data2.url);
        if (proxied2) return proxied2;
      }
    }
  } catch {
    // fall through
  }

  return new Response("GIF unavailable", { status: 502 });
}
