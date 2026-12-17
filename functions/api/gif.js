const WAIFU_POOLS = {
  happy: [
    "https://media.tenor.com/nYnvtIcsVKMAAAAM/happy-anime-girl-anime.gif",
    "https://media.tenor.com/4xHDhZeuWfsAAAAM/oshi-no-ko-arima-kana.gif"
  ],
  thumbsup: [
    "https://media.tenor.com/eXtSyyoGgmAAAAAM/bocchi-the-rock-ryo-yamada.gif",
    "https://media.tenor.com/CLAKWuXxsEQAAAAM/kaguya-okay-eating-lumiscend.gif"
  ],
  smile: [
    "https://media.tenor.com/nDaSflnxEK4AAAAM/smile-anime.gif",
    "https://media.tenor.com/4xHDhZeuWfsAAAAM/oshi-no-ko-arima-kana.gif"
  ],
  baka: [
    "https://media.tenor.com/03VCLMyKfL4AAAAM/pout-anime-pout.gif",
    "https://media.tenor.com/vJkmEeHcmf8AAAAM/hmph-umaru-doma.gif"
  ],
  cry: [
    "https://media.tenor.com/VO2in_SxlvAAAAAM/sad-taiga-aisaka.gif",
    "https://media.tenor.com/tsKtJOqDOGAAAAAM/k-on-anime.gif"
  ]
};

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
  const pool = WAIFU_POOLS[cat] || WAIFU_POOLS.happy;

  // Pick a random verified 100% female waifu GIF from the curated pool
  const startIdx = Math.floor(Math.random() * pool.length);
  for (let i = 0; i < pool.length; i++) {
    const gifUrl = pool[(startIdx + i) % pool.length];
    try {
      const proxied = await proxyGif(gifUrl);
      if (proxied) return proxied;
    } catch {
      // try next in pool
    }
  }

  return new Response("GIF unavailable", { status: 502 });
}
