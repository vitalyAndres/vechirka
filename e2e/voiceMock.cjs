// Підміна speechSynthesis для перевірок: «український голос», який записує сказане у window.__spoken.
module.exports.mockVoice = async (context) => {
  await context.addInitScript(() => {
    const voice = { name: 'Microsoft Ostap Online (Natural) - Ukrainian (Ukraine)', lang: 'uk-UA', voiceURI: 'ostap', localService: false, default: false };
    window.__spoken = [];
    class Utterance {
      constructor(text) {
        this.text = text;
      }
    }
    window.SpeechSynthesisUtterance = Utterance;
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voice],
        speak: (u) => window.__spoken.push(u.text),
        cancel: () => {},
        addEventListener: () => {},
      },
    });
  });
};
