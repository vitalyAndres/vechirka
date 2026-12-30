// Підміна speechSynthesis для перевірок: «український голос», який записує сказане у window.__spoken.
// Фраза «звучить» реальний час (~60 мс на символ); обірвані cancel() фрази рахуються у window.__cut.
module.exports.mockVoice = async (context) => {
  // THEME=paper node e2e/<гра>.cjs — прогнати будь-яку перевірку в обраній темі
  if (process.env.THEME) await context.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  // Серверних голосів «нема»: інакше ведучий у режимі «Авто» говорив би ними, а не підміною
  await context.route('**/api/tts/engines', (r) => r.fulfill({ json: { engines: [] } }));
  await context.addInitScript(() => {
    const voice = { name: 'Microsoft Ostap Online (Natural) - Ukrainian (Ukraine)', lang: 'uk-UA', voiceURI: 'ostap', localService: false, default: false };
    window.__spoken = [];
    window.__cut = [];
    class Utterance {
      constructor(text) {
        this.text = text;
      }
    }
    window.SpeechSynthesisUtterance = Utterance;
    const queue = [];
    let current = null;
    let timer = null;
    const next = () => {
      current = queue.shift() ?? null;
      if (!current) return;
      window.__spoken.push(current.text);
      (window.__spokenMeta ??= []).push({ text: current.text, pitch: current.pitch ?? 1, rate: current.rate ?? 1, voice: current.voice?.name ?? '' });
      const u = current;
      timer = setTimeout(() => {
        current = null;
        u.onend?.();
        next();
      }, u.text.length * 60);
    };
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voice],
        get speaking() {
          return !!current;
        },
        paused: false,
        speak: (u) => {
          queue.push(u);
          if (!current) next();
        },
        cancel: () => {
          queue.length = 0;
          if (current) {
            window.__cut.push(current.text);
            clearTimeout(timer);
            const u = current;
            current = null;
            setTimeout(() => u.onerror?.({ error: 'interrupted' }), 0);
          }
        },
        pause: () => {},
        resume: () => {},
        addEventListener: () => {},
      },
    });
  });
};
