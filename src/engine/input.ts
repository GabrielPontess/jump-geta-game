interface InputHandlers {
  /** Devolve se o comando valeu. Se não, no toque, tenta de novo ao soltar o dedo. */
  press: () => boolean;
  toggleMute: () => void;
  togglePause: () => void;
  /** Gesto que libera o áudio. No toque, o navegador só aceita ao soltar o dedo. */
  gesture: () => void;
  blur: () => void;
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button') !== null;
}

/** O clique em um botão ou link é dele, e não do jogo. */
function isControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a') !== null;
}

/** Com um painel aberto, teclas e toques são dele. */
function isDialogOpen(): boolean {
  return document.querySelector('dialog[open]') !== null;
}

export function listenInput(handlers: InputHandlers): void {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isDialogOpen()) return;

    if (event.code === 'KeyM' && !event.repeat) {
      handlers.gesture();
      handlers.toggleMute();
    } else if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) {
      handlers.gesture();
      handlers.togglePause();
    } else if (event.code === 'ArrowUp' || (event.code === 'Space' && !isButton(event.target))) {
      event.preventDefault(); // Evita rolar a página.
      if (event.repeat) return;
      handlers.gesture();
      handlers.press();
    }
  });

  let pressOnRelease = false;
  window.addEventListener('pointerdown', (event) => {
    const isPress =
      event.isPrimary && event.button === 0 && !isControl(event.target) && !isDialogOpen();
    pressOnRelease = isPress && !handlers.press();
  });
  window.addEventListener('pointerup', () => {
    handlers.gesture();
    if (pressOnRelease) handlers.press();
    pressOnRelease = false;
  });

  window.addEventListener('blur', handlers.blur);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handlers.blur();
  });
}
