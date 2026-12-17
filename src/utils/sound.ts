/**
 * 极简提示音 —— 用 Web Audio API 实时合成短促「咔哒」声，不依赖任何音频资源文件。
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended') void ctx.resume();
        return ctx;
    } catch {
        return null;
    }
}

/** 播放快捷开关音效（一次短促的向下扫频提示音） */
export function playSwitchSound(): void {
    const ac = getCtx();
    if (!ac) return;
    const t = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(500, t + 0.07);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.005); // 快速起音
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);  // 快速衰减

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.12);
}
