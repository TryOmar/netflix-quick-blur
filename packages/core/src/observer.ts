import { DOM_IDS } from './selectors';

export interface ObserverController {
  disconnect: () => void;
  trigger: () => void;
}

export interface PlayerObserverOptions {
  /** Minimum ms between consecutive callbacks when controls are already mounted. */
  throttleMs?: number;
  /** Target node to observe. Defaults to document.body. */
  target?: Node;
  /**
   * Cheap guard evaluated before any mutation filtering. Return false to skip work entirely
   * (for example on Netflix browse pages where there is no player to decorate).
   */
  isActive?: () => boolean;
}

const IGNORED_ANCESTOR_SELECTORS = [
  `#${DOM_IDS.wrap}`,
  '.player-timedtext',
  '[data-uia="player-timedtext"]',
  '.watch-video--scrubber-container',
  '[data-uia="timeline"]',
];

function isIgnoredNode(node: Node | null): boolean {
  if (!node) return false;
  const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
  if (!el || typeof el.closest !== 'function') return false;
  for (const selector of IGNORED_ANCESTOR_SELECTORS) {
    if (el.closest(selector)) return true;
  }
  return false;
}

/**
 * Returns true if any mutation record represents a meaningful structural DOM change
 * outside subtitles, progress scrubbers, and our own injected nodes.
 */
function hasRelevantMutation(mutations: MutationRecord[]): boolean {
  for (const m of mutations) {
    if (m.type !== 'childList') continue;
    if (m.addedNodes.length === 0 && m.removedNodes.length === 0) continue;
    if (isIgnoredNode(m.target)) continue;

    // Ignore pure text-node mutations (e.g., clock ticks, dynamic label text)
    let hasElementChange = false;
    for (let i = 0; i < m.addedNodes.length; i++) {
      if (m.addedNodes[i].nodeType === 1 && !isIgnoredNode(m.addedNodes[i])) {
        hasElementChange = true;
        break;
      }
    }
    if (!hasElementChange) {
      for (let i = 0; i < m.removedNodes.length; i++) {
        if (m.removedNodes[i].nodeType === 1 && !isIgnoredNode(m.removedNodes[i])) {
          hasElementChange = true;
          break;
        }
      }
    }

    if (hasElementChange) return true;
  }
  return false;
}

/**
 * Creates a filtered, throttled DOM mutation observer that ignores subtitle ticks,
 * scrubber animations, and self-inflicted mutations so playback and captions stay smooth.
 */
export function createPlayerObserver(
  onMount: () => void,
  options: PlayerObserverOptions = {}
): ObserverController {
  const target = options.target ?? document.body;
  const throttleMs = options.throttleMs ?? 200;

  let rafId: number | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let lastRunAt = 0;
  let disposed = false;

  const execute = () => {
    if (disposed) return;
    lastRunAt = Date.now();
    rafId = null;
    onMount();
  };

  const runScheduled = (immediate = false) => {
    if (disposed) return;

    const btn = typeof document !== 'undefined' ? document.getElementById(DOM_IDS.btn) : null;
    const needsMount = !btn || !btn.isConnected;

    if (immediate || needsMount) {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (rafId === null) {
        rafId = requestAnimationFrame(execute);
      }
      return;
    }

    const elapsed = Date.now() - lastRunAt;
    if (elapsed >= throttleMs) {
      if (rafId === null) {
        rafId = requestAnimationFrame(execute);
      }
      return;
    }

    if (timerId === null) {
      timerId = setTimeout(() => {
        timerId = null;
        if (!disposed && rafId === null) {
          rafId = requestAnimationFrame(execute);
        }
      }, throttleMs - elapsed);
    }
  };

  const observer = new MutationObserver((mutations) => {
    if (options.isActive && !options.isActive()) return;
    if (!hasRelevantMutation(mutations)) return;
    runScheduled(false);
  });

  observer.observe(target, {
    childList: true,
    subtree: true,
  });

  // Run immediately once
  runScheduled(true);

  return {
    disconnect: () => {
      disposed = true;
      observer.disconnect();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    },
    trigger: () => runScheduled(true),
  };
}
