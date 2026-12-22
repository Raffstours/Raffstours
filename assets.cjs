const sharp = require("sharp"),
  fs = require("fs"),
  dir = "./artwork/";
async function run() {
  await sharp("logo.jpg")
    .extract({ left: 95, top: 104, width: 435, height: 395 })
    .resize(280)
    .png()
    .toFile("public/logo.png");
  for (const f of fs.readdirSync(dir)) {
    const img = sharp(dir + f),
      { width: w, height: h } = await img.metadata();
    console.log(w, h);
    if (f === "hero.png")
      await img.webp({ quality: 88 }).toFile("public/hero.webp");
    else
      for (let i = 0; i < 4; i++)
        await img
          .clone()
          .extract({
            left: Math.floor(((i % 2) * w) / 2) + 2,
            top: Math.floor(i / 2) * Math.floor(h / 2) + 2,
            width: Math.floor(w / 2) - 4,
            height: Math.floor(h / 2) - 4,
          })
          .webp({ quality: 86 })
          .toFile("public/" + i + ".webp");
  }
}
run();
