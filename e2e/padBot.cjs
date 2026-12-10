// Бот-пульт: цілиться панеллю прицілу на телефоні й тисне «Удар!».
// dir — напрям у координатах поля (як на ТВ), power 0…1. Вгору на пульті = вгору на ТВ.
module.exports.padShoot = async (phone, dir, power, beforeShoot) => {
  const pad = await phone.locator('[data-testid=aim-pad]').boundingBox();
  const scale = pad.width / 200;
  const cx = pad.x + pad.width / 2;
  const cy = pad.y + pad.height / 2;
  // Рогатка: тягнемо в протилежний бік; відстань від центру — 6 + сила × 78 (одиниць панелі)
  const r = (6 + power * 78) * scale;
  await phone.mouse.move(cx, cy);
  await phone.mouse.down();
  for (let k = 1; k <= 4; k++) {
    await phone.mouse.move(cx - dir.x * r * (k / 4), cy - dir.y * r * (k / 4));
    await phone.waitForTimeout(30);
  }
  await phone.mouse.up();
  await phone.waitForTimeout(80);
  if (beforeShoot) await beforeShoot();
  await phone.click('[data-testid=shoot]');
};

/** Стан гри з екрана ведучого */
module.exports.hostState = (host) => host.evaluate(() => window.__gamePublic);
