const WAIFU_POOLS = {
  happy: [
    "https://media.tenor.com/nYnvtIcsVKMAAAAM/happy-anime-girl-anime.gif",
    "https://media.tenor.com/ssO9d-jnRYIAAAAM/chika-fujiwara-spinning.gif",
    "https://media.tenor.com/PZKyYjt9gboAAAAM/happy-anime.gif",
    "https://media.tenor.com/89QSIUPhqBkAAAAM/anime-girl-happy.gif",
    "https://media.tenor.com/V5wT9INjE_YAAAAM/cute-anime-girl-phone-yuri-crowsbo.gif",
    "https://media.tenor.com/myCsjxxbtXAAAAAM/anime-happy.gif",
    "https://media.tenor.com/jxoSU-VpuzQAAAAM/anime-anime-girl.gif",
    "https://media.tenor.com/p22X8hXlxe0AAAAM/arisa-ayase-ayase-arisa.gif",
    "https://media.tenor.com/PyBUTiZXnPoAAAAM/norn-ace-cinderella-gray.gif"
  ],
  thumbsup: [
    "https://media.tenor.com/eXtSyyoGgmAAAAAM/bocchi-the-rock-ryo-yamada.gif",
    "https://media.tenor.com/sfbEmYhnzaAAAAAM/clannad-fujibayashi-kyou.gif",
    "https://media.tenor.com/6wdT25AaeQUAAAAM/buenas-noches-amor.gif",
    "https://media.tenor.com/CLAKWuXxsEQAAAAM/kaguya-okay-eating-lumiscend.gif",
    "https://media.tenor.com/tPfEQC6tWyYAAAAM/wink-anime.gif",
    "https://media.tenor.com/EcoHisMzZGcAAAAM/starful.gif",
    "https://media.tenor.com/TiEN8ncuLG4AAAAM/iroha-ore-gairu.gif",
    "https://media.tenor.com/SENM5TMtwIMAAAAM/anime-banished-from-the-heros-party.gif"
  ],
  smile: [
    "https://media.tenor.com/nDaSflnxEK4AAAAM/smile-anime.gif",
    "https://media.tenor.com/CChrygtDC2YAAAAM/waguri-waguri-anime.gif",
    "https://media.tenor.com/bLFXZI2dsPsAAAAM/caprisun.gif",
    "https://media.tenor.com/-yy6veRpfYIAAAAM/kuch-bhi-kamome.gif",
    "https://media.tenor.com/4xHDhZeuWfsAAAAM/oshi-no-ko-arima-kana.gif",
    "https://media.tenor.com/RmqS7PHT4-QAAAAM/zero-two-darling-and-the-franxx.gif",
    "https://media.tenor.com/egSbYvOFmb8AAAAM/blushing-anime-girl.gif",
    "https://media.tenor.com/RW8l1sP-8nEAAAAM/blushing-my-dress-up-darling.gif",
    "https://media.tenor.com/rVVbXeg8II0AAAAM/shy-anime-girl-mohime-mohime.gif"
  ],
  baka: [
    "https://media.tenor.com/03VCLMyKfL4AAAAM/pout-anime-pout.gif",
    "https://media.tenor.com/5WjbhNCkMeEAAAAM/anime-i-want-to-end-this-love-game.gif",
    "https://media.tenor.com/vJkmEeHcmf8AAAAM/hmph-umaru-doma.gif",
    "https://media.tenor.com/d_pL1WslyB8AAAAM/anime-pout.gif",
    "https://media.tenor.com/fsqQehWgyOIAAAAM/bubu.gif",
    "https://media.tenor.com/3EgO4ozQzp4AAAAM/anime-raphtalia.gif",
    "https://media.tenor.com/Fkgun6veQW0AAAAM/akane-kurokawa-kurokawa-akane.gif",
    "https://media.tenor.com/2b8bkKXIUBUAAAAM/nico-wakatsuki.gif",
    "https://media.tenor.com/VOubYYQiZdcAAAAM/shikimori-shikimoris-not-just-cute.gif",
    "https://media.tenor.com/trPGuTTqq0cAAAAM/anime-dispair-my-dress-up-darling-season-2.gif",
    "https://media.tenor.com/3aw2OudSDTQAAAAM/anime-shrimp-anime-girl-shocked.gif",
    "https://media.tenor.com/azT_TO47rQ4AAAAM/k-on.gif"
  ],
  cry: [
    "https://media.tenor.com/VO2in_SxlvAAAAAM/sad-taiga-aisaka.gif",
    "https://media.tenor.com/28o7DXpg4PEAAAAM/aya-asagiri-asagiri.gif",
    "https://media.tenor.com/tsKtJOqDOGAAAAAM/k-on-anime.gif",
    "https://media.tenor.com/Bhq1WZGJfqIAAAAM/frieren-cry-frieren-beyond-journey%27s-end.gif",
    "https://media.tenor.com/jotyiHEoUGUAAAAM/anime.gif",
    "https://media.tenor.com/qp7ISHHTkyMAAAAM/cry.gif",
    "https://media.tenor.com/DifoWwjRvOcAAAAM/tohru-honda-tohru.gif",
    "https://media.tenor.com/YseiXI4o5bsAAAAM/sad-pout.gif",
    "https://media.tenor.com/OmLOJV5gTaQAAAAM/reze-sad.gif",
    "https://media.tenor.com/D--yGsQy2EsAAAAM/crying-girl-anime.gif",
    "https://media.tenor.com/8FVJdijHFRkAAAAM/sad-anime.gif",
    "https://media.tenor.com/cZAW8f5L1O0AAAAM/sad-anime.gif"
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
