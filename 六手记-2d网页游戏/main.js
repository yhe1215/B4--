/* ============================================================
   1. 舞台自适应
   ============================================================ */
const STAGE_W = 1980;
const STAGE_H = 1020;

function fitStage() {
    const stage = document.getElementById('stage');
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
fitStage();
window.addEventListener('resize', fitStage);

/* ============================================================
   1.5 音频管理（全新加入）
   ============================================================ */
const AudioMgr = (() => {
    const paths = {
        title: 'bg/begin/title.m4a',
        wrong: 'bg/begin/wrong.m4a',
        studio: 'bg/begin/ws.m4a',
        click: 'bg/click.m4a',
        candle: 'bg/scene1/candle.mp3',
        chenplot: 'bg/scene1/chenplot.mp3',
        chenplot1: 'bg/scene1/chenplot1.mp3',
        jumps: 'bg/scene1/jumps.m4a',
        memory1: 'bg/scene1/memory1.mp3',
        radio: 'bg/scene2/audio.m4a',
        memory2: 'bg/scene2/memory2.mp3',
        lingplot: 'bg/scene2/lingplot.mp3',
        tapemusic: 'bg/scene2/tapemusic.m4a',
        C4: 'bg/scene2/C4.m4a',
        D4: 'bg/scene2/D4.m4a',
        E4: 'bg/scene2/E4.m4a',
        G4: 'bg/scene2/G4.m4a',
        A4: 'bg/scene2/A4.m4a'
    };

    const bgmMap = new Map();
    let pendingTitle = false;

    function getSrc(name) {
        return paths[name] || name;
    }

    function fade(audio, target, duration, onDone) {
        const start = audio.volume;
        if (duration <= 0 || !isFinite(duration)) {
            audio.volume = Math.max(0, Math.min(1, target));
            if (onDone) onDone();
            return Promise.resolve();
        }
        const t0 = performance.now();
        return new Promise(resolve => {
            function step(now) {
                const k = Math.min(1, (now - t0) / duration);
                audio.volume = Math.max(0, Math.min(1, start + (target - start) * k));
                if (k < 1) requestAnimationFrame(step);
                else { if (onDone) onDone(); resolve(); }
            }
            requestAnimationFrame(step);
        });
    }

    function tryPlay(audio, onSuccess, onFail) {
        const p = audio.play();
        if (p && p.then) {
            p.then(() => {
                if (onSuccess) onSuccess();
            }).catch(err => {
                console.warn('[AudioMgr] 播放失败:', audio.src, '|', err.name, '|', err.message);
                if (onFail) onFail(err);
            });
        } else {
            if (onSuccess) onSuccess();
        }
    }

    function unlock() {
        if (pendingTitle) {
            pendingTitle = false;
            playSfx('title', { volume: 0.65 });
        }
        bgmMap.forEach((entry) => {
            if (entry.pending) {
                entry.pending = false;
                entry.audio.volume = 0;
                tryPlay(entry.audio, () => {
                    fade(entry.audio, entry.targetVolume, entry.fadeIn || 600);
                }, () => {
                    entry.pending = true;
                });
            }
        });
    }

    function playSfx(name, opts = {}) {
        const src = getSrc(name);
        const audio = new Audio(src);
        audio.loop = !!opts.loop;
        audio.volume = Math.max(0, Math.min(1, opts.volume ?? 0.5));
        console.log('[AudioMgr] SFX:', src, 'vol:', audio.volume);
        tryPlay(audio, null, () => {
            if (name === 'title') pendingTitle = true;
        });
        return audio;
    }

    function playBgm(id, name, opts = {}) {
        const loop = opts.loop !== false;
        const volume = Math.max(0, Math.min(1, opts.volume ?? 0.35));
        const fadeIn = opts.fadeIn ?? 0;
        const restart = !!opts.restart;
        const src = getSrc(name);

        let entry = bgmMap.get(id);

        if (entry && !restart) {
            entry.targetVolume = volume;
            if (entry.audio.paused) {
                entry.audio.volume = 0;
                entry.pending = false;
                console.log('[AudioMgr] BGM 恢复:', src);
                tryPlay(entry.audio, () => {
                    fade(entry.audio, volume, fadeIn || 500);
                }, () => {
                    entry.pending = true;
                    entry.fadeIn = fadeIn;
                });
            } else if (Math.abs(entry.audio.volume - volume) > 0.01) {
                fade(entry.audio, volume, Math.min(500, fadeIn || 300));
            }
            return entry;
        }

        if (entry && restart) {
            entry.audio.pause();
            entry.audio.currentTime = 0;
            bgmMap.delete(id);
        }

        const audio = new Audio(src);
        audio.loop = loop;
        audio.volume = fadeIn > 0 ? 0 : volume;

        const newEntry = { audio, targetVolume: volume, fadeIn, pending: false };
        bgmMap.set(id, newEntry);

        console.log('[AudioMgr] BGM 开始:', src, 'loop:', loop, 'vol:', volume);
        tryPlay(audio, () => {
            if (fadeIn > 0) fade(audio, volume, fadeIn);
        }, () => {
            newEntry.pending = true;
        });

        return newEntry;
    }

    function stopBgm(id, opts = {}) {
        const entry = bgmMap.get(id);
        if (!entry) return Promise.resolve();
        entry.pending = false;
        const audio = entry.audio;
        const fadeOut = opts.fadeOut ?? 0;
        console.log('[AudioMgr] BGM 停止:', audio.src);
        if (fadeOut <= 0) {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 0;
            bgmMap.delete(id);
            return Promise.resolve();
        }
        return fade(audio, 0, fadeOut).then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 0;
            bgmMap.delete(id);
        });
    }

    function pauseBgm(id, opts = {}) {
        const entry = bgmMap.get(id);
        if (!entry) return Promise.resolve();
        const audio = entry.audio;
        const fadeOut = opts.fadeOut ?? 0;
        console.log('[AudioMgr] BGM 暂停:', audio.src);
        if (fadeOut <= 0) {
            audio.pause();
            return Promise.resolve();
        }
        return fade(audio, 0, fadeOut).then(() => {
            audio.pause();
        });
    }

    document.addEventListener('pointerdown', unlock, { capture: true });
    document.addEventListener('click', unlock, { capture: true });

    return { playSfx, playBgm, stopBgm, pauseBgm, unlock };
})();

/* 全局点击音效：每次点击都触发 */
document.getElementById('stage').addEventListener('click', () => {
    AudioMgr.unlock();
    AudioMgr.playSfx('click', { volume: 0.3 });
}, true);

/* 开场加一个很小的“点击任意处开启声音”提示，不破坏原流程 */
(function addAudioHint() {
    const hint = document.createElement('div');
    hint.id = 'audio-unlock-hint';
    hint.textContent = '（点击任意处开启声音）';
    hint.style.cssText = `
        position:absolute; left:50%; bottom:40px; transform:translateX(-50%);
        color:#A62B1F; font-size:16px; letter-spacing:2px; opacity:0.7;
        z-index:9999; pointer-events:none; transition:opacity 1s;
        font-family:"Microsoft YaHei", serif;
    `;
    document.getElementById('stage').appendChild(hint);
    function hide() {
        hint.style.opacity = '0';
        setTimeout(() => hint.remove(), 1000);
        document.removeEventListener('pointerdown', hide, true);
    }
    document.addEventListener('pointerdown', hide, true);
    setTimeout(() => { if (hint.parentNode) hide(); }, 12000);
})();

/* ============================================================
   2. 状态与基础函数
   ============================================================ */
const state = {
    currentTool: 'hand',
    inCloseup: false,
    readNote: false,
    obtainedCards: false,
    statueEventTriggered: false,
    readCalendar: false
};

const playSound = (name) => console.log(`[旧版占位音效]: ${name}`);
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/* ============================================================
   3. 全新对白系统
   ============================================================ */
const dialogueBox = document.getElementById('dialogue-box');
const speaker = document.getElementById('speaker');
const dialogueText = document.getElementById('dialogue-text');

let isTyping = false;
let typingInterval = null;
let currentFullText = "";
let dialogueResolve = null;

function showDialogue(name, text) {
    return new Promise(resolve => {
        dialogueBox.style.display = 'block';
        speaker.innerText = name;

        currentFullText = text;
        dialogueText.innerHTML = "";
        let i = 0;

        isTyping = true;
        clearInterval(typingInterval);

        typingInterval = setInterval(() => {
            if (i < text.length) {
                dialogueText.innerHTML += text[i];
                i++;
            } else {
                clearInterval(typingInterval);
                isTyping = false;
            }
        }, 40);

        dialogueResolve = resolve;
    });
}

document.getElementById('stage').addEventListener('click', (e) => {
    if (dialogueBox.style.display === 'block') {
        e.stopPropagation();
        e.preventDefault();

        if (isTyping) {
            clearInterval(typingInterval);
            dialogueText.innerHTML = currentFullText;
            isTyping = false;
        } else {
            dialogueBox.style.display = 'none';
            if (dialogueResolve) {
                const resolveFn = dialogueResolve;
                dialogueResolve = null;
                resolveFn();
            }
        }
    }
});

/* ============================================================
   4. 开场动画
   ============================================================ */
const introText = document.getElementById('intro-text');
const titleImg = document.getElementById('title-img');
const introLayer = document.getElementById('intro-layer');
const gameLayer = document.getElementById('game-layer');
const dialogueBoxIntro = document.getElementById('dialogue-box-intro');
const candle = document.getElementById('candle-glow');

function typeText(text, element, speed = 120) {
    return new Promise((resolve) => {
        let i = 0;
        element.innerHTML = "";
        const timer = setInterval(() => {
            if (i < text.length) {
                element.innerHTML += text[i];
                i++;
            } else {
                clearInterval(timer);
                resolve();
            }
        }, speed);
    });
}

async function playIntro() {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    candle.style.opacity = "1";
    await wait(2000);
    playSound('S01_noise');

    await typeText("师父说，出师那天，会把最后一道线教给我。", introText, 120);
    await wait(1000);
    introText.innerHTML = "";
    await typeText("今天他不在。像，先来了。", introText, 120);
    await wait(2000);

    dialogueBoxIntro.style.opacity = "0";
    playSound('S03_drawline');
    await wait(1000);

    candle.style.opacity = "0";

    titleImg.style.display = "block";
    void titleImg.offsetWidth;
    titleImg.style.opacity = "1";
    titleImg.style.transform = "translate(-50%, -50%) scale(1)";
    titleImg.style.filter = "drop-shadow(0 0 30px rgba(166, 43, 31, 0.9))";

    playSound('S_title_appear');
    AudioMgr.playSfx('title', { volume: 0.65 });

    await wait(3500);

    titleImg.style.opacity = "0";
    titleImg.style.transform = "translate(-50%, -50%) scale(1.1)";
    await wait(1000);

    introLayer.style.display = "none";
    gameLayer.style.display = "block";
    void gameLayer.offsetWidth;
    gameLayer.style.opacity = "1";

    document.getElementById('toolbar-container').style.display = "flex";

    AudioMgr.playBgm('studio', 'bg/begin/ws.m4a', {
        loop: true,
        volume: 0.35,
        fadeIn: 1500
    });

    playSound('S02_clock');
    await wait(1500);

    await showDialogue("李弘权", "师父……又去哪儿了。");
    await showDialogue("李弘权", "（我得先整理好工具台，准备今天的工作。）");
}

window.addEventListener('load', playIntro);

/* ============================================================
   5. 工具栏交互与翻页
   ============================================================ */
const closeupLayer = document.getElementById('closeup-layer');
const tooltip = document.getElementById('custom-tooltip');
const stage = document.getElementById('stage');

let currentToolbarPage = 0;
const toolsPerPage = 5;

function updateToolbarUI() {
    const track = document.getElementById('toolbar-track');
    const visibleBtns = Array.from(document.querySelectorAll('#toolbar-track .tool-btn')).filter(btn => btn.style.display !== 'none');
    const maxPage = Math.ceil(visibleBtns.length / toolsPerPage) - 1;

    if (currentToolbarPage > maxPage) currentToolbarPage = maxPage;
    if (currentToolbarPage < 0) currentToolbarPage = 0;

    track.style.transform = `translateX(-${currentToolbarPage * toolsPerPage * 100}px)`;

    document.getElementById('toolbar-left-btn').style.display = currentToolbarPage > 0 ? 'flex' : 'none';
    document.getElementById('toolbar-right-btn').style.display = currentToolbarPage < maxPage ? 'flex' : 'none';
}

document.getElementById('toolbar-left-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentToolbarPage > 0) {
        currentToolbarPage--;
        updateToolbarUI();
    }
});
document.getElementById('toolbar-right-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    currentToolbarPage++;
    updateToolbarUI();
});

function bindToolEvents() {
    document.querySelectorAll('.tool-btn').forEach(btn => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = "true";

        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (this.classList.contains('locked')) return;
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            state.currentTool = this.getAttribute('data-tool');
        });

        btn.addEventListener('mousemove', (e) => {
            const text = btn.getAttribute('data-tooltip');
            if (!text) return;

            tooltip.innerText = text;
            const stageRect = stage.getBoundingClientRect();
            const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);

            const localX = (e.clientX - stageRect.left) / scale;
            const localY = (e.clientY - stageRect.top) / scale;

            tooltip.style.left = `${localX}px`;
            tooltip.style.top = `${localY}px`;
            tooltip.style.opacity = '1';
            tooltip.style.transform = `translate(-50%, -100%) translateY(-10px)`;
        });

        btn.addEventListener('mouseleave', () => {
            tooltip.style.opacity = '0';
        });
    });
}
bindToolEvents();

/* ============================================================
   6. 主场景交互
   ============================================================ */
document.getElementById('hotspot-statue').addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.inCloseup) return;
    playSound('S_click_statue');

    const bgImg = document.getElementById('closeup-bg');
    const btnReturn = document.getElementById('btn-return');
    const hintGlow = document.getElementById('statue-hint-glow');

    if (state.statueEventTriggered) {
        bgImg.src = 'assets/images/studio-table-em.png';
        document.getElementById('hotspot-note').style.display = 'none';
        document.getElementById('hotspot-cards').style.display = 'none';
        btnReturn.style.display = 'block';
        hintGlow.style.display = 'none';
    } else {
        bgImg.src = 'assets/images/studio-table.png';
        document.getElementById('hotspot-note').style.display = 'block';

        if (state.obtainedCards) {
            document.getElementById('hotspot-cards').style.display = 'block';
            btnReturn.style.display = 'none';
            hintGlow.style.display = 'block';
        } else {
            btnReturn.style.display = 'block';
            hintGlow.style.display = 'none';
            document.getElementById('hotspot-cards').style.display = state.readNote ? 'block' : 'none';
        }
    }

    closeupLayer.style.display = 'block';
    void closeupLayer.offsetWidth;
    closeupLayer.style.opacity = '1';
    state.inCloseup = true;
});

document.getElementById('hotspot-right-cabinet').addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.inCloseup) return;
    const rightTexts = ["柜子打不开。", "师兄把钥匙放在哪里呢？", "柜子上落满了灰尘。"];
    showDialogue("李弘权", rightTexts[Math.floor(Math.random() * rightTexts.length)]);
});

document.getElementById('hotspot-wall').addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.inCloseup) return;
    const wallTexts = ["墙上贴着几张符咒，有些年头了。", "墙上全是水渍和霉斑。"];
    showDialogue("李弘权", wallTexts[Math.floor(Math.random() * wallTexts.length)]);
});

/* ============================================================
   7. 特写层交互
   ============================================================ */
const noteModal = document.getElementById('note-modal');
const cardModal = document.getElementById('card-modal');
const statue3Modal = document.getElementById('statue3-modal');
const btnReturn = document.getElementById('btn-return');

btnReturn.addEventListener('click', (e) => {
    e.stopPropagation();
    playSound('S_click_return');
    closeupLayer.style.opacity = '0';
    setTimeout(() => {
        closeupLayer.style.display = 'none';
        state.inCloseup = false;

        if (state.statueEventTriggered) {
            document.getElementById('hotspot-to-chapter1').style.display = 'block';
        }
    }, 500);
});

document.getElementById('hotspot-note').addEventListener('click', (e) => {
    e.stopPropagation();
    playSound('S_paper');
    noteModal.style.display = 'flex';
    void noteModal.offsetWidth;
    noteModal.style.opacity = '1';
});

noteModal.addEventListener('click', () => {
    noteModal.style.opacity = '0';
    setTimeout(() => {
        noteModal.style.display = 'none';
        if (!state.readNote) {
            state.readNote = true;
            document.getElementById('hotspot-cards').style.display = 'block';
        }
    }, 400);
});

document.getElementById('hotspot-cards').addEventListener('click', async (e) => {
    e.stopPropagation();

    if (state.obtainedCards && !state.statueEventTriggered) {
        playSound('S_click_statue');
        statue3Modal.style.display = 'flex';
        void statue3Modal.offsetWidth;
        statue3Modal.style.opacity = '1';

        statue3Modal.onclick = async () => {
            statue3Modal.onclick = null;
            playSound('S_heartbeat');

            const eyeGlow = document.getElementById('eye-glow');
            eyeGlow.classList.add('flash');
            setTimeout(() => eyeGlow.classList.remove('flash'), 800);

            statue3Modal.classList.add('shake-hard');
            setTimeout(() => statue3Modal.classList.remove('shake-hard'), 500);

            await wait(1500);

            await showDialogue("李弘权", "发...发生了什么？");
            await showDialogue("李弘权", "是错觉吗？");
            await showDialogue("李弘权", "这尊像怎么只有三臂？");

            document.getElementById('closeup-bg').src = 'assets/images/studio-table-em.png';
            state.statueEventTriggered = true;
            document.getElementById('statue-hint-glow').style.display = 'none';
            document.getElementById('hotspot-cards').style.display = 'none';
            document.getElementById('hotspot-note').style.display = 'none';
            btnReturn.style.display = 'block';

            statue3Modal.style.opacity = '0';
            setTimeout(() => {
                statue3Modal.style.display = 'none';
            }, 500);
        };
        return;
    }

    if (!state.obtainedCards) {
        if (cardModal.style.display === 'flex') return;

        playSound('S_click_card');
        cardModal.style.display = 'flex';
        void cardModal.offsetWidth;
        cardModal.style.opacity = '1';

        await wait(300);
        await showDialogue("李弘权", "这里有六张卡牌。");
        await showDialogue("李弘权", "分别是：弓弩、箭矢、莲花、铃铛、手剑和五股杵。");

        cardModal.onclick = async () => {
            cardModal.onclick = null;
            cardModal.style.opacity = '0';
            playSound('S_card_fly');

            await playCardFlyInAnimation();

            cardModal.style.display = 'none';
            state.obtainedCards = true;

            document.getElementById('statue-hint-glow').style.display = 'block';
            btnReturn.style.display = 'none';
        };
    }
});

async function playCardFlyInAnimation() {
    return new Promise((resolve) => {
        const stage = document.getElementById('stage');
        const animLayer = document.getElementById('card-animation-layer');
        const currentScale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
        const stageRect = stage.getBoundingClientRect();

        const startX = 1980 / 2;
        const startY = 1020 / 2;

        const toolCard = document.getElementById('tool-card');
        toolCard.style.display = 'flex';
        toolCard.style.opacity = '0';
        bindToolEvents();

        updateToolbarUI();

        setTimeout(() => {
            const targetRect = toolCard.getBoundingClientRect();
            const targetX = (targetRect.left + targetRect.width / 2 - stageRect.left) / currentScale;
            const targetY = (targetRect.top + targetRect.height / 2 - stageRect.top) / currentScale;

            const flyImg = document.createElement('img');
            flyImg.src = 'assets/images/card.png';
            flyImg.className = 'flying-card';
            flyImg.style.left = `${startX}px`;
            flyImg.style.top = `${startY}px`;
            animLayer.appendChild(flyImg);

            void flyImg.offsetWidth;

            flyImg.style.transform = `translate(${targetX - startX - 60}px, ${targetY - startY - 60}px) scale(0.5)`;
            flyImg.style.opacity = '0.2';

            setTimeout(() => {
                flyImg.remove();
                toolCard.style.opacity = '1';
                resolve();
            }, 800);
        }, 100);
    });
}

/* ============================================================
   8. 场景切换
   ============================================================ */
document.getElementById('hotspot-to-chapter1').addEventListener('click', (e) => {
    e.stopPropagation();
    playSound('S09_transition');

    AudioMgr.stopBgm('studio', { fadeOut: 800 });

    document.getElementById('hotspot-to-chapter1').style.display = 'none';

    const scene1Layer = document.getElementById('scene1-layer');
    scene1Layer.style.display = 'block';
    void scene1Layer.offsetWidth;
    scene1Layer.style.opacity = '1';

    setTimeout(() => {
        document.getElementById('scene-container').style.display = 'none';
        currentToolbarPage = 0;
        updateToolbarUI();
    }, 1000);
});

document.getElementById('btn-return-to-studio').addEventListener('click', (e) => {
    e.stopPropagation();
    playSound('S_click_return');

    AudioMgr.playBgm('studio', 'bg/begin/ws.m4a', {
        loop: true,
        volume: 0.35,
        fadeIn: 800
    });

    const scene1Layer = document.getElementById('scene1-layer');
    scene1Layer.style.opacity = '0';

    setTimeout(() => {
        scene1Layer.style.display = 'none';
        document.getElementById('scene-container').style.display = 'block';
        document.getElementById('hotspot-to-chapter1').style.display = 'block';
    }, 1000);
});

/* ============================================================
   9. 第一章 workplace 交互逻辑
   ============================================================ */
const c1CloseupLayer = document.getElementById('c1-closeup-layer');
const c1BtnReturn = document.getElementById('c1-btn-return');
const c1MagHotspot = document.getElementById('c1-mag-hotspot');
const btnReturnToStudio = document.getElementById('btn-return-to-studio');
let c1IsKnifeGathered = false;

function closeC1Closeup() {
    playSound('S_click_return');

    if (document.getElementById('c1-img-knife').style.display === 'block' && !c1IsKnifeGathered) {
        c1IsKnifeGathered = true;
        document.getElementById('c1-hotspot-knife').style.display = 'none';

        const track = document.getElementById('toolbar-track');
        const itemDiv = document.createElement('div');
        itemDiv.className = 'tool-btn';
        itemDiv.setAttribute('data-tool', 'hilt');
        itemDiv.setAttribute('data-tooltip', '半截剑穗');
        itemDiv.innerHTML = '<img src="assets/scene1/hilt.png" alt="半截剑穗">';
        track.appendChild(itemDiv);

        bindToolEvents();

        const visibleBtns = Array.from(document.querySelectorAll('#toolbar-track .tool-btn')).filter(btn => btn.style.display !== 'none');
        currentToolbarPage = Math.ceil(visibleBtns.length / toolsPerPage) - 1;
        updateToolbarUI();
    }

    if (document.getElementById('c1-img-calendar').style.display === 'block') {
        state.readCalendar = true;
    }

    if (state.readCalendar && c1IsKnifeGathered) {
        document.getElementById('c1-hotspot-paper').style.display = 'block';
    }

    c1CloseupLayer.style.opacity = '0';
    setTimeout(() => {
        c1CloseupLayer.style.display = 'none';
        document.getElementById('c1-img-calendar').style.display = 'none';
        document.getElementById('c1-paper-box').style.display = 'none';
        document.getElementById('c1-draw-line-layer').style.display = 'none';
        document.getElementById('c1-img-knife').style.display = 'none';
        c1BtnReturn.style.display = 'none';

        document.getElementById('c1-black-lines').style.opacity = '0';
        document.getElementById('c1-wrist-glow').style.opacity = '0';
        c1MagHotspot.style.display = 'none';

        btnReturnToStudio.style.display = 'block';
    }, 500);
}

c1BtnReturn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeC1Closeup();
});

// 1. 挂历
document.getElementById('c1-hotspot-calendar').addEventListener('click', async (e) => {
    e.stopPropagation();
    playSound('S_paper');

    btnReturnToStudio.style.display = 'none';

    document.getElementById('c1-img-calendar').style.display = 'block';
    c1CloseupLayer.style.display = 'block';
    void c1CloseupLayer.offsetWidth;
    c1CloseupLayer.style.opacity = '1';

    await wait(300);
    await showDialogue("李弘权", "初七……十七……廿七，圈起来的是什么重要的日子吗？");

    c1BtnReturn.style.display = 'block';
});

// 2. 白纸
document.getElementById('c1-hotspot-paper').addEventListener('click', async (e) => {
    e.stopPropagation();

    btnReturnToStudio.style.display = 'none';

    document.getElementById('c1-paper-box').style.display = 'block';
    c1CloseupLayer.style.display = 'block';
    void c1CloseupLayer.offsetWidth;
    c1CloseupLayer.style.opacity = '1';

    setTimeout(() => {
        document.getElementById('c1-wrist-glow').style.opacity = '1';
    }, 500);

    setTimeout(() => {
        document.getElementById('c1-black-lines').style.opacity = '1';
    }, 1500);

    await wait(500);
    await showDialogue("李弘权", "这是什么？");
    await showDialogue("李弘权", "这里看不清，需要用放大镜。");

    c1MagHotspot.style.display = 'block';
});

// 3. 白纸：放大镜
c1MagHotspot.addEventListener('click', async (e) => {
    e.stopPropagation();

    if (state.currentTool !== 'magnifier') {
        await showDialogue("李弘权", "（应该换个工具仔细看看……）");
        return;
    }

    playSound('S03_drawline');
    c1MagHotspot.style.display = 'none';

    await showDialogue("李弘权", "这张佛像的手稿，这里多了一条线……");
    await showDialogue("李弘权", "不像是画错，像是，被人描上去的？");

    c1BtnReturn.style.display = 'block';

    setTimeout(() => {
        startMemorySequence();
    }, 1000);
});

// 4. 小刀
document.getElementById('c1-hotspot-knife').addEventListener('click', async (e) => {
    e.stopPropagation();
    playSound('S_click_statue');

    btnReturnToStudio.style.display = 'none';

    document.getElementById('c1-img-knife').style.display = 'block';
    c1CloseupLayer.style.display = 'block';
    void c1CloseupLayer.offsetWidth;
    c1CloseupLayer.style.opacity = '1';

    await wait(300);

    await showDialogue("李弘权", "这是...陈师兄的？");
    await showDialogue("李弘权", "怎么就剩半截剑穗了？");
    await showDialogue("李弘权", "剑在这儿住过。");

    c1BtnReturn.style.display = 'block';
});

/* ============================================================
   10. 忆境逻辑模块
   ============================================================ */
async function startMemorySequence() {
    const layer = document.getElementById('memory-layer');
    const faceContainer = document.getElementById('memory-face-container');
    const scene = document.getElementById('memory-scene');
    const blinkTop = document.querySelector('.blink-top');
    const blinkBottom = document.querySelector('.blink-bottom');

    layer.style.display = 'block';
    layer.style.opacity = '1';

    faceContainer.style.display = 'flex';
    faceContainer.style.opacity = '1';

    AudioMgr.playSfx('jumps', { volume: 0.75 });

    scene.style.display = 'none';
    scene.style.opacity = '0';
    blinkTop.style.height = '0%';
    blinkBottom.style.height = '0%';

    playSound('S_heartbeat_face');
    await wait(1500);

    faceContainer.style.display = 'none';
    faceContainer.style.opacity = '0';

    scene.style.display = 'block';

    AudioMgr.playBgm('memory1', 'bg/scene1/memory1.mp3', {
        loop: true,
        volume: 0.35,
        fadeIn: 1000
    });

    blinkTop.style.height = '50%';
    blinkBottom.style.height = '50%';
    await wait(1000);

    scene.style.opacity = '1';
    await wait(300);

    blinkTop.style.height = '0%';
    blinkBottom.style.height = '0%';

    await wait(1000);

    document.dispatchEvent(new CustomEvent('memorySceneReady'));
}

const memState = {
    wrongCount: 0,
    correctCuts: 0,
    isAnimating: false
};

document.addEventListener('memorySceneReady', () => {
    initMemoryPuzzle();
});

function initMemoryPuzzle() {
    const container = document.getElementById('memory-interact-container');
    container.innerHTML = '';

    memState.wrongCount = 0;
    memState.correctCuts = 0;
    memState.isAnimating = false;

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.style.position = "absolute";
    svg.style.top = "0";
    svg.style.left = "0";
    svg.style.zIndex = "10";
    container.appendChild(svg);

    const candleFlame = document.createElement('div');
    candleFlame.id = 'memory-candle-flame';
    container.appendChild(candleFlame);

    const shadow = document.createElement('div');
    shadow.id = 'memory-shadow';
    container.appendChild(shadow);

    const flash = document.createElement('div');
    flash.id = 'memory-error-flash';
    container.appendChild(flash);

    const safePositions = [
        { x: 300, y: 300 },
        { x: 180, y: 550 },
        { x: 350, y: 780 },
        { x: 850, y: 820 },
        { x: 1130, y: 820 },
        { x: 1630, y: 780 },
        { x: 1800, y: 550 },
        { x: 1680, y: 300 }
    ];

    for (let i = safePositions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [safePositions[i], safePositions[j]] = [safePositions[j], safePositions[i]];
    }

    const woodData = [
        { id: 1, text: '壹' }, { id: 2, text: '贰' }, { id: 3, text: '叁' },
        { id: 4, text: '肆' }, { id: 5, text: '伍' }, { id: 6, text: '陆' },
        { id: 7, text: '柒' }
    ];

    for (let i = woodData.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [woodData[i], woodData[j]] = [woodData[j], woodData[i]];
    }

    const startX = 990;
    const startY = 380;

    woodData.forEach((data, index) => {
        const pos = safePositions[index];

        const wood = document.createElement('div');
        wood.className = 'memory-wood';
        wood.id = `wood-${data.id}`;
        wood.style.left = `${pos.x - 40}px`;
        wood.style.top = `${pos.y}px`;
        wood.innerHTML = `<span>${data.text}</span>`;
        container.appendChild(wood);

        const ctrlX = (startX + pos.x) / 2;
        const ctrlY = Math.max(startY, pos.y) + 100;
        const endX = pos.x;
        const endY = pos.y + 15;
        const pathD = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;

        const line = document.createElementNS(svgNS, "path");
        line.setAttribute("id", `line-${data.id}`);
        line.setAttribute("class", "memory-red-line");
        line.setAttribute("d", pathD);
        svg.appendChild(line);

        const hitArea = document.createElementNS(svgNS, "path");
        hitArea.setAttribute("d", pathD);
        hitArea.setAttribute("fill", "none");
        hitArea.setAttribute("stroke", "transparent");
        hitArea.setAttribute("stroke-width", "25");
        hitArea.style.pointerEvents = "stroke";
        hitArea.style.cursor = "pointer";
        svg.appendChild(hitArea);

        hitArea.addEventListener('click', () => handleCutLine(data.id));
        wood.addEventListener('click', () => handleCutLine(data.id));
    });

    setTimeout(async () => {
        await showDialogue("李弘权", "呼！啥玩意儿闪了一下。这里是哪里？");
        await showDialogue("李弘权", "门呢？？有人吗？（慌张）");
        await showDialogue("李弘权", "这些红线勒得好紧……用手根本扯不断。");
        await showDialogue("李弘权", "背包中的剑是不是颤了一下？");

        const swordBtn = document.querySelector('.tool-btn[data-tool="sword"]');
        if (swordBtn) swordBtn.classList.add('guide-active');
    }, 1000);
}

async function handleCutLine(id) {
    if (memState.isAnimating) return;

    if (state.currentTool !== 'sword') {
        await showDialogue("李弘权", "（红线太韧了，需要找个利器……）");
        const swordBtn = document.querySelector('.tool-btn[data-tool="sword"]');
        if (swordBtn) swordBtn.classList.add('guide-active');
        return;
    }

    const swordBtn = document.querySelector('.tool-btn[data-tool="sword"]');
    if (swordBtn) swordBtn.classList.remove('guide-active');

    const line = document.getElementById(`line-${id}`);
    const wood = document.getElementById(`wood-${id}`);

    if (line.classList.contains('cut')) return;

    playSound('S_sword_cut');

    const isCorrect = [3, 5, 7].includes(id);

    if (isCorrect) {
        memState.correctCuts++;

        line.classList.add('cut');
        wood.classList.add('falling');

        if (memState.correctCuts === 3) {
            memState.isAnimating = true;
            await wait(500);

            document.getElementById('memory-candle-flame').classList.add('lit');
            playSound('S_fire_start');
            AudioMgr.playSfx('candle', { volume: 0.7 });

            const container = document.getElementById('memory-interact-container');
            const swordGlow = document.createElement('div');
            swordGlow.style.cssText = "position:absolute; top:45%; left:50%; transform:translate(-50%,-50%); width:100px; height:200px; background:radial-gradient(ellipse, rgba(255,215,0,0.8) 0%, transparent 70%); opacity:0; transition:opacity 1s, transform 1s; z-index:20; pointer-events:none;";
            container.appendChild(swordGlow);

            swordGlow.innerHTML = '<img src="assets/images/sword.png" style="width:100%; height:100%; object-fit:contain; filter: drop-shadow(0 0 20px #ffd700);">';

            await wait(100);
            swordGlow.style.opacity = '1';
            swordGlow.style.transform = 'translate(-50%, -60%) scale(1.2)';

            playSound('S_sword_appear');
            await wait(1500);

            await showDialogue("李弘权", "烛火亮了……剩下的线自己解开了。");
            await showDialogue("李弘权", "这尊佛像的中心……浮出了一把剑。");

            const layer = document.getElementById('memory-layer');
            layer.style.opacity = '0';
            setTimeout(() => {
                layer.style.display = 'none';
                startDrawLineSequence();
            }, 1000);
        }
    } else {
        memState.wrongCount++;

        AudioMgr.playSfx('wrong', { volume: 0.6 });

        line.classList.add('cut');
        wood.classList.add('falling');
        playSound('S_heartbeat');

        document.getElementById('memory-candle-flame').classList.remove('lit');

        const shadow = document.getElementById('memory-shadow');
        if (memState.wrongCount === 1) {
            shadow.style.opacity = '0.3';
        } else if (memState.wrongCount === 2) {
            shadow.style.opacity = '0.6';
        } else if (memState.wrongCount >= 3) {
            shadow.style.opacity = '1';
        }

        const flash = document.getElementById('memory-error-flash');
        flash.classList.add('flash');
        setTimeout(() => flash.classList.remove('flash'), 500);

        if (memState.wrongCount >= 3) {
            memState.isAnimating = true;
            await showDialogue("李弘权", "呃啊！……头好痛……影子……不止一个！");

            document.body.style.background = "#300";
            await wait(1500);
            document.body.style.background = "#000";
            initMemoryPuzzle();
        } else {
            await showDialogue("李弘权", "不对……这根线不该断！蜡烛熄灭了……");
        }
    }
}

function startDrawLineSequence() {
    AudioMgr.stopBgm('memory1', { fadeOut: 1000 });

    const drawLayer = document.getElementById('c1-draw-line-layer');
    drawLayer.style.display = 'block';

    document.getElementById('c1-closeup-layer').style.display = 'block';
    document.getElementById('c1-closeup-layer').style.opacity = '1';
    document.getElementById('c1-paper-box').style.display = 'none';
    document.getElementById('c1-btn-return').style.display = 'none';

    showDialogue("导师", "听着，将你的手腕沉下去。这里的线是跟，不是描。慢慢来。");

    const hitArea = document.getElementById('draw-hit-area');
    const userPath = document.getElementById('user-drawn-path');
    const guidePath = document.getElementById('guide-path');
    const pathLength = guidePath.getTotalLength();

    let isDrawing = false;
    let progress = 0;

    hitArea.addEventListener('mousedown', (e) => {
        isDrawing = true;
        progress = 0;
        userPath.setAttribute('d', '');
        playSound('S03_drawline');
    });

    hitArea.addEventListener('mousemove', (e) => {
        if (!isDrawing) return;
        progress += 15;
        if (progress > pathLength) progress = pathLength;
        userPath.style.strokeDasharray = `${progress} ${pathLength}`;
    });

    window.addEventListener('mouseup', () => {
        isDrawing = false;
    });

    hitArea.addEventListener('mousedown', async () => {
        userPath.style.strokeDasharray = `0 ${pathLength}`;
        userPath.style.transition = 'stroke-dasharray 2.5s ease-in-out';
        void userPath.offsetWidth;
        userPath.style.strokeDasharray = `${pathLength} ${pathLength}`;

        await wait(2500);

        if (hitArea.style.display !== 'none') {
            hitArea.style.display = 'none';
            triggerMemoryPlayback();
        }
    });
}

async function triggerMemoryPlayback() {
    document.getElementById('c1-draw-line-layer').style.display = 'none';
    document.getElementById('c1-btn-return').style.display = 'block';

    startCinematicMemory();
}

async function startCinematicMemory() {
    const cineLayer = document.createElement('div');
    cineLayer.className = 'cine-layer-container';

    cineLayer.innerHTML = `
        <img id="cine-img-1" class="cine-bg-img" src="" alt="">
        <div id="cine-red-overlay-1" class="cine-red-overlay"></div>
        <div id="cine-text-1" class="cine-text-overlay"></div>
    `;
    document.getElementById('stage').appendChild(cineLayer);

    AudioMgr.playBgm('chenplot', 'bg/scene1/chenplot.mp3', {
        loop: true,
        volume: 0.45,
        fadeIn: 2000
    });

    await wait(100);
    cineLayer.style.opacity = '1';
    playSound('S_memory_ambient');
    await wait(2000);

    const imgEl = document.getElementById('cine-img-1');
    const textEl = document.getElementById('cine-text-1');
    const redOverlay = document.getElementById('cine-red-overlay-1');

    const sequence = [
        { text: "1979 年。修复学徒陈守一。", img: "assets/plot/chen1.png" },
        { text: "脚手架塌的那晚，绳只能保一头——佛像，或者他自己。", img: "assets/plot/chenbig.png", sfx: 'chenplot1' },
        { text: "师兄大喊：该断的就断，不许回头！！！", img: "assets/plot/chen.png" },
        { text: "他剪断了系着自己的那根。", img: "assets/plot/chens.png" },
        { text: "——像活了 1 分。", img: "second/foxiang.png", isRed: true },
        { text: "他成了「剑」。", img: "second/foxiang.png", isRed: true, holdTime: 4000 }
    ];

    for (let i = 0; i < sequence.length; i++) {
        const step = sequence[i];

        imgEl.style.opacity = '0';
        await wait(500);
        imgEl.src = step.img;
        void imgEl.offsetWidth;
        imgEl.style.opacity = '1';

        textEl.style.opacity = '0';
        textEl.innerHTML = step.text;
        void textEl.offsetWidth;
        textEl.style.opacity = '1';

        if (step.sfx) {
            AudioMgr.playSfx(step.sfx, { volume: 0.8 });
        }

        if (step.isRed) {
            redOverlay.style.opacity = '1';
        }

        await wait(step.holdTime || 3000);
    }

    await wait(1000);

    await showDialogue("李弘权", "……导师？！您是什么时候回来的？");

    await AudioMgr.stopBgm('chenplot', { fadeOut: 2000 });

    await showDialogue("导师", "我一直都在。");

    cineLayer.style.opacity = '0';

    setTimeout(() => {
        cineLayer.remove();
        document.getElementById('scene1-layer').style.opacity = '0';
        setTimeout(() => {
            document.getElementById('scene1-layer').style.display = 'none';
            playStatueHandTransition();
        }, 1000);
    }, 2000);
}

async function playStatueHandTransition() {
    const transLayer = document.getElementById('ch1-to-ch2-transition');
    const statue3 = document.getElementById('trans-statue3');
    const hand = document.getElementById('trans-hand');
    const flash = document.getElementById('trans-flash');

    transLayer.style.display = 'flex';
    statue3.style.opacity = '0';
    hand.style.opacity = '0';
    flash.style.opacity = '0';

    playSound('S_memory_fade_out');
    await wait(1000);

    statue3.style.opacity = '1';
    await wait(2500);

    playSound('S_flash_burst');
    flash.style.transition = 'opacity 0.3s';
    flash.style.opacity = '1';

    await wait(300);
    statue3.style.opacity = '0';
    hand.style.opacity = '1';
    flash.style.opacity = '0';

    await wait(1500);

    await showDialogue("李弘权", "这是……师父给的佛像，一只手出现了？！");
    await showDialogue("李弘权", "是陈师兄的...记忆吗？");

    transLayer.style.transition = 'opacity 2s';
    transLayer.style.opacity = '0';
    await wait(2000);
    transLayer.style.display = 'none';

    startChapter2Sequence();
}

async function startChapter2Sequence() {
    playSound('S_water_drop');
    await wait(1000);

    const ch2Layer = document.getElementById('chapter2-layer');
    ch2Layer.style.display = 'block';
    void ch2Layer.offsetWidth;
    ch2Layer.style.opacity = '1';

    await wait(2500);

    playSound('S_bell_chime');
    await wait(800);

    await showDialogue("李弘权", "（猛地吸气）……出，出来了？");
    await showDialogue("李弘权", "这里……什么时候变得这么冷了。");
    await showDialogue("李弘权", "不对，这里怎么回事？");

    bindChapter2Events();
}

const ch2State = {
    hasTape: false,
    hasInsertedTape: false,
    hasNote: false,
    isPlayingRadio: false
};

function bindChapter2Events() {
    document.getElementById('ch2-hotspot-bell').addEventListener('mouseenter', (e) => {
        playSound('S_bell_chime');
    });

    document.getElementById('ch2-hotspot-drawer').addEventListener('click', async (e) => {
        e.stopPropagation();
        if (ch2State.hasTape) return;

        playSound('S_paper');
        const tapeModal = document.getElementById('ch2-tape-modal');
        tapeModal.style.display = 'flex';
        void tapeModal.offsetWidth;
        tapeModal.style.opacity = '1';

        await wait(300);
        await showDialogue("李弘权", "好久远的磁带，这还能用吗？");

        tapeModal.onclick = async () => {
            tapeModal.onclick = null;
            playSound('S_card_fly');
            tapeModal.style.opacity = '0';
            setTimeout(() => { tapeModal.style.display = 'none'; }, 400);

            const track = document.getElementById('toolbar-track');
            const tapeDiv = document.createElement('div');
            tapeDiv.className = 'tool-btn';
            tapeDiv.id = 'tool-tape';
            tapeDiv.setAttribute('data-tool', 'tape');
            tapeDiv.setAttribute('data-tooltip', '磁带');
            tapeDiv.innerHTML = '<img src="assets/scene2/audiotape.png" alt="磁带">';
            track.appendChild(tapeDiv);

            bindToolEvents();

            const visibleBtns = Array.from(document.querySelectorAll('#toolbar-track .tool-btn')).filter(btn => btn.style.display !== 'none');
            currentToolbarPage = Math.ceil(visibleBtns.length / toolsPerPage) - 1;
            updateToolbarUI();

            ch2State.hasTape = true;
        };
    });

    document.getElementById('ch2-hotspot-radio').addEventListener('click', (e) => {
        e.stopPropagation();
        const closeup = document.getElementById('ch2-radio-closeup');
        closeup.style.display = 'block';
        void closeup.offsetWidth;
        closeup.style.opacity = '1';
    });

    document.getElementById('ch2-btn-return-radio').addEventListener('click', (e) => {
        e.stopPropagation();
        playSound('S_click_return');

        AudioMgr.pauseBgm('radio', { fadeOut: 300 });

        const closeup = document.getElementById('ch2-radio-closeup');
        closeup.style.opacity = '0';
        setTimeout(() => { closeup.style.display = 'none'; }, 500);
    });

    document.getElementById('ch2-radio-hotspot').addEventListener('click', async (e) => {
        e.stopPropagation();

        AudioMgr.playBgm('radio', 'bg/scene2/audio.mp3', {
            loop: true,
            volume: 0.35,
            fadeIn: 500
        });

        if (ch2State.isPlayingRadio) return;

        if (ch2State.hasInsertedTape) {
            await playRadioSound(false);
            return;
        }

        if (state.currentTool === 'tape') {
            const tapeNode = document.getElementById('tool-tape');
            if (tapeNode) tapeNode.remove();
            ch2State.hasInsertedTape = true;

            document.querySelector('.tool-btn[data-tool="hand"]').click();
            updateToolbarUI();

            await playRadioSound(true);
            return;
        }

        await showDialogue("李弘权", "老式收音机……里面好像卡着什么东西。");
        await showDialogue("李弘权", "没有电池，它为什么会发出微弱的声音？");
    });
}

async function playRadioSound(isFirstTime) {
    if (ch2State.isPlayingRadio) return;
    ch2State.isPlayingRadio = true;

    playSound('S_radio_static');
    await showDialogue("收音机", "滋滋啦啦....滋啦...");

    AudioMgr.playSfx('tapemusic', { volume: 0.5 });

    await showDialogue("收音机", "给小满，听第三...三遍");

    playSound('S_radio_melody');
    await wait(2000);

    await showDialogue("收音机", "滋滋滋...给小满...滋啦遍");

    if (isFirstTime && !ch2State.hasNote) {
        await showDialogue("李弘权", "我还是写下来，说不定有用呢。");

        document.getElementById('toolbar-container').style.boxShadow = "0 -10px 30px rgba(255, 215, 0, 0.8)";

        const track = document.getElementById('toolbar-track');
        const noteDiv = document.createElement('div');
        noteDiv.className = 'tool-btn';
        noteDiv.id = 'tool-note';
        noteDiv.setAttribute('data-tool', 'note');
        noteDiv.setAttribute('data-tooltip', '便签');
        noteDiv.innerHTML = '<div style="width:40px; height:50px; background:#f4e9cd; border:1px solid #ccc; display:flex; justify-content:center; align-items:center; color:#333; font-size:12px; font-weight:bold;">♪</div>';
        track.appendChild(noteDiv);

        bindToolEvents();

        const visibleBtns = Array.from(document.querySelectorAll('#toolbar-track .tool-btn')).filter(btn => btn.style.display !== 'none');
        currentToolbarPage = Math.ceil(visibleBtns.length / toolsPerPage) - 1;
        updateToolbarUI();

        noteDiv.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
            noteDiv.classList.add('active');
            state.currentTool = 'note';

            const noteModal = document.getElementById('ch2-note-modal');
            noteModal.style.display = 'flex';
            void noteModal.offsetWidth;
            noteModal.style.opacity = '1';

            noteModal.onclick = async () => {
                noteModal.style.opacity = '0';
                document.getElementById('toolbar-container').style.boxShadow = "none";

                setTimeout(() => {
                    noteModal.style.display = 'none';

                    if (document.getElementById('ch2-radio-closeup').style.display === 'block') {
                        document.getElementById('ch2-radio-closeup').style.display = 'none';

                        playSound('S_radio_static');
                        const whiteFlash = document.getElementById('ch2-white-flash');
                        whiteFlash.style.transition = 'opacity 0.3s ease-in';
                        whiteFlash.style.opacity = '1';

                        setTimeout(() => {
                            startCh2MemorySequence();
                            whiteFlash.style.transition = 'opacity 1s ease-out';
                            whiteFlash.style.opacity = '0';
                        }, 300);
                    } else {
                        document.querySelector('.tool-btn[data-tool="hand"]').click();
                    }
                }, 400);
            };
        });

        ch2State.hasNote = true;
    }

    ch2State.isPlayingRadio = false;
}

/* ============================================================
   11. 第二章忆境·五铃阵法
   ============================================================ */
const ch2MemState = {
    sequence: ['E4', 'G4', 'E4', 'D4', 'C4'],
    currentIndex: 0,
    wrongCount: 0,
    isAnimating: false,
    isReady: false
};

const bellData = [
    { note: 'C4', x: 20, y: 30 },
    { note: 'D4', x: 35, y: 28 },
    { note: 'E4', x: 50, y: 26 },
    { note: 'G4', x: 65, y: 28 },
    { note: 'A4', x: 80, y: 30 }
];

async function startCh2MemorySequence() {
    document.getElementById('ch2-radio-closeup').style.display = 'none';

    const memLayer = document.getElementById('ch2-memory-layer');
    memLayer.style.display = 'block';
    void memLayer.offsetWidth;
    memLayer.style.opacity = '1';

    AudioMgr.playBgm('memory2', 'bg/scene2/memory2.mp3', {
        loop: true,
        volume: 0.35,
        fadeIn: 1000
    });

    ch2MemState.currentIndex = 0;
    ch2MemState.wrongCount = 0;
    ch2MemState.isAnimating = false;
    ch2MemState.isReady = false;

    const bgNormal = document.getElementById('ch2-mem-bg-normal');
    const bgHorror = document.getElementById('ch2-mem-bg-horror');
    const shadow = document.getElementById('ch2-mem-shadow');
    bgNormal.style.opacity = '1';
    bgHorror.style.opacity = '0';
    shadow.style.opacity = '0';

    const container = document.getElementById('ch2-bells-container');
    container.innerHTML = '';
    const stageRect = document.getElementById('stage').getBoundingClientRect();
    const currentScale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);

    bellData.forEach(bell => {
        const spot = document.createElement('div');
        spot.className = 'ch2-bell-hotspot';
        spot.style.left = `${bell.x - 6}%`;
        spot.style.top = `${bell.y - 15}%`;
        spot.style.width = '12%';
        spot.style.height = '30%';

        spot.addEventListener('mousemove', (e) => {
            const tooltip = document.getElementById('ch2-bell-tooltip');
            tooltip.innerText = bell.note;

            const localX = (e.clientX - stageRect.left) / currentScale;
            const localY = (e.clientY - stageRect.top) / currentScale;

            tooltip.style.left = `${localX + 20}px`;
            tooltip.style.top = `${localY + 20}px`;
            tooltip.style.opacity = '1';
        });

        spot.addEventListener('mouseleave', () => {
            document.getElementById('ch2-bell-tooltip').style.opacity = '0';
        });

        spot.addEventListener('click', (e) => {
            e.stopPropagation();
            handleCh2BellClick(bell.note);
        });

        container.appendChild(spot);
    });

    await wait(1000);
    playSound('S_water_drop');
    await showDialogue("李弘权", "这里是……水底？");
    await showDialogue("李弘权", "这些大钟……还有旁边的石碑。");
    await showDialogue("李弘权", "（上面写着：五铃同响是噪音，把门外那首歌还给铃。）");
    await showDialogue("李弘权", "难道……要用刚才记下来的旋律去敲它们？");

    const bellBtn = document.querySelector('.tool-btn[data-tool="bell"]');
    if (bellBtn) bellBtn.classList.add('guide-active');

    ch2MemState.isReady = true;
}

async function handleCh2BellClick(note) {
    if (!ch2MemState.isReady || ch2MemState.isAnimating) return;

    if (state.currentTool !== 'bell') {
        await showDialogue("李弘权", "（直接用拳头砸？不行，得用能发出声音的法器……）");
        return;
    }

    const bellBtn = document.querySelector('.tool-btn[data-tool="bell"]');
    if (bellBtn) bellBtn.classList.remove('guide-active');

    AudioMgr.playSfx(note, { volume: 0.8 });

    const currentExpected = ch2MemState.sequence[ch2MemState.currentIndex];

    if (note === currentExpected) {
        playSound(`S_bell_${note}`);
        ch2MemState.currentIndex++;

        if (ch2MemState.currentIndex >= ch2MemState.sequence.length) {
            ch2MemState.isReady = false;
            triggerCh2MemorySuccess();
        }
    } else {
        ch2MemState.isAnimating = true;
        ch2MemState.currentIndex = 0;
        ch2MemState.wrongCount++;
        triggerCh2HorrorPenalty();
    }
}

async function triggerCh2HorrorPenalty() {
    playSound('S_heartbeat');

    const bgHorror = document.getElementById('ch2-mem-bg-horror');
    const shadow = document.getElementById('ch2-mem-shadow');
    const flash = document.getElementById('ch2-mem-error-flash');
    const layer = document.getElementById('ch2-memory-layer');

    bgHorror.style.opacity = '1';
    flash.classList.add('flash');
    layer.classList.add('shake-hard');
    setTimeout(() => layer.classList.remove('shake-hard'), 500);

    if (ch2MemState.wrongCount === 1) {
        shadow.style.opacity = '0.4';
        await wait(500);
        await showDialogue("李弘权", "敲错了！它……它睁眼了！");
        await showDialogue("李弘权", "门缝里好像有东西……必须从头再来！");
    } else if (ch2MemState.wrongCount === 2) {
        shadow.style.opacity = '0.8';
        await wait(500);
        await showDialogue("李弘权", "不……门缝里的影子越来越清晰了！");
        await showDialogue("李弘权", "冷静，李弘权，别乱敲！");
    } else if (ch2MemState.wrongCount >= 3) {
        shadow.style.opacity = '1';
        await wait(500);
        await showDialogue("李弘权", "呃啊！……头好痛……影子……不止一个！");

        const deathOverlay = document.getElementById('ch2-death-overlay');
        deathOverlay.style.display = 'flex';
        setTimeout(() => {
            deathOverlay.querySelector('h1').style.opacity = '1';
        }, 100);

        await wait(2500);

        deathOverlay.style.display = 'none';
        deathOverlay.querySelector('h1').style.opacity = '0';
        bgHorror.style.opacity = '0';
        shadow.style.opacity = '0';
        flash.classList.remove('flash');

        layer.style.opacity = '0';
        setTimeout(() => {
            layer.style.display = 'none';
            document.getElementById('ch2-radio-closeup').style.display = 'block';
            document.getElementById('ch2-radio-closeup').style.opacity = '1';
            document.querySelector('.tool-btn[data-tool="hand"]').click();
        }, 1000);

        await wait(1000);
        await showDialogue("李弘权", "呼……呼……刚刚那是幻觉吗？");
        await showDialogue("李弘权", "必须再试一次。");

        return;
    }

    flash.classList.remove('flash');
    ch2MemState.isAnimating = false;
}

async function triggerCh2MemorySuccess() {
    playSound('S_bell_chime');
    await showDialogue("李弘权", "成了！远处的门，开了。");

    startCh2CinematicMemory();
}

async function startCh2CinematicMemory() {
    const cineLayer = document.createElement('div');
    cineLayer.className = 'cine-layer-container';

    cineLayer.innerHTML = `
        <img id="cine-img-2" class="cine-bg-img" src="" alt="">
        <div id="cine-red-overlay-2" class="cine-red-overlay"></div>
        <div id="cine-text-2" class="cine-text-overlay"></div>
    `;
    document.getElementById('stage').appendChild(cineLayer);

    AudioMgr.stopBgm('memory2', { fadeOut: 1500 });

    AudioMgr.playBgm('lingplot', 'bg/scene2/lingplot.mp3', {
        loop: true,
        volume: 0.4,
        fadeIn: 2000
    });

    await wait(100);
    cineLayer.style.opacity = '1';
    playSound('S_memory_ambient');
    await wait(2000);

    const imgEl = document.getElementById('cine-img-2');
    const textEl = document.getElementById('cine-text-2');
    const redOverlay = document.getElementById('cine-red-overlay-2');

    const sequence = [
        { text: "1993 年。修复学徒林小满。", img: "assets/plot/ling1.png" },
        { text: "师兄出门前把风铃挂在门框：说好了，铃响就回来。", img: "assets/plot/ling1.png" },
        { text: "她把每一遍雨声都听成铃声，听了一夜。", img: "assets/plot/ling1.png" },
        { text: "天亮时铃响了。进门的，却是收房租的人。", img: "assets/plot/ling2.png", isMulti: ["assets/plot/ling2.png", "assets/plot/ling3.png", "assets/plot/ling4.png"] },
        { text: "——像活了 1 分。", img: "second/foxiang.png", isRed: true },
        { text: "她成了「铃」。", img: "second/foxiang.png", isRed: true, holdTime: 4000 }
    ];

    for (let i = 0; i < sequence.length; i++) {
        const step = sequence[i];

        imgEl.style.opacity = '0';
        await wait(500);
        imgEl.src = step.img;
        void imgEl.offsetWidth;
        imgEl.style.opacity = '1';

        textEl.style.opacity = '0';
        textEl.innerHTML = step.text;
        void textEl.offsetWidth;
        textEl.style.opacity = '1';

        if (step.isRed) {
            redOverlay.style.opacity = '1';
        }

        let frameTimer = null;
        if (step.isMulti) {
            let frameIndex = 0;
            frameTimer = setInterval(() => {
                frameIndex = (frameIndex + 1) % step.isMulti.length;
                imgEl.src = step.isMulti[frameIndex];
            }, 600);
        }

        await wait(step.holdTime || 3000);

        if (frameTimer) clearInterval(frameTimer);
    }

    await wait(2000);

    cineLayer.style.opacity = '0';
    setTimeout(() => {
        cineLayer.remove();
        startCh2DrawLineSequence();
    }, 2000);
}

// 第二章专属描线（左手）
function startCh2DrawLineSequence() {
    AudioMgr.stopBgm('lingplot', { fadeOut: 2000 });

    const drawLayer = document.getElementById('ch2-draw-layer');
    drawLayer.style.display = 'block';

    showDialogue("导师", "我教过你的，手腕发力，跟线。");

    const hitArea = document.getElementById('ch2-draw-hit-area');
    const userPath = document.getElementById('ch2-user-drawn-path');
    const guidePath = document.getElementById('ch2-guide-path');
    const pathLength = guidePath.getTotalLength();

    let isDrawing = false;
    let progress = 0;

    if (hitArea.dataset.bound) return;
    hitArea.dataset.bound = "true";

    hitArea.addEventListener('mousedown', (e) => {
        isDrawing = true;
        progress = 0;
        userPath.setAttribute('d', '');
        playSound('S03_drawline');
    });

    hitArea.addEventListener('mousemove', (e) => {
        if (!isDrawing) return;
        progress += 15;
        if (progress > pathLength) progress = pathLength;
        userPath.style.strokeDasharray = `${progress} ${pathLength}`;
    });

    window.addEventListener('mouseup', () => {
        isDrawing = false;
    });

    hitArea.addEventListener('mousedown', async () => {
        userPath.style.strokeDasharray = `0 ${pathLength}`;
        userPath.style.transition = 'stroke-dasharray 2.5s ease-in-out';
        void userPath.offsetWidth;
        userPath.style.strokeDasharray = `${pathLength} ${pathLength}`;

        await wait(2500);

        if (hitArea.style.display !== 'none') {
            hitArea.style.display = 'none';
            triggerCh2HandsTransition();
        }
    });
}

// 4. 双佛手显现
async function triggerCh2HandsTransition() {
    document.getElementById('ch2-draw-layer').style.display = 'none';

    const ultraEnding = document.getElementById('ch2-ultra-ending');
    const hand1 = document.getElementById('ch2-end-hand1');
    const hand2 = document.getElementById('ch2-end-hand2');
    const flash = document.getElementById('ch2-end-flash');

    ultraEnding.style.display = 'flex';
    hand1.style.opacity = '0';
    hand2.style.opacity = '0';
    flash.style.opacity = '0';

    playSound('S_memory_fade_out');
    await wait(1000);

    hand1.style.opacity = '1';
    await wait(2500);

    playSound('S_flash_burst');
    flash.style.transition = 'opacity 0.3s';
    flash.style.opacity = '1';
    await wait(300);

    hand1.style.opacity = '0';
    hand2.style.opacity = '1';
    flash.style.opacity = '0';

    await wait(1500);

    await showDialogue("李弘权", "第二只手，是她的。");
    await showDialogue("导师", "是。铃声响了，而她却没回来。");

    ultraEnding.style.transition = 'opacity 2s';
    ultraEnding.style.opacity = '0';
    await wait(2000);
    ultraEnding.style.display = 'none';

    startCh2DawnSequence();
}

// 5. 天亮转场与结局
async function startCh2DawnSequence() {
    const memLayer = document.getElementById('ch2-memory-layer');
    memLayer.style.display = 'block';
    memLayer.style.opacity = '1';

    document.getElementById('ch2-mem-bg-horror').style.opacity = '0';
    document.getElementById('ch2-mem-shadow').style.opacity = '0';

    const dawnGlow = document.getElementById('ch2-dawn-glow');
    dawnGlow.style.opacity = '1';

    const bgNormal = document.getElementById('ch2-mem-bg-normal');
    bgNormal.style.transition = 'filter 3s';
    bgNormal.style.filter = 'brightness(1.5) contrast(1.2)';

    playSound('S_water_drop');
    await wait(1000);

    await showDialogue("李弘权", "她等到了天亮...竟就为了一个铃声。");

    playSound('S_bell_ring_clear');
    await wait(2000);

    const blackOverlay = document.createElement('div');
    blackOverlay.style.cssText = "position:absolute; top:0; left:0; width:100%; height:100%; background:#000; z-index:9998; opacity:0; transition:opacity 3s; pointer-events:none;";
    document.getElementById('stage').appendChild(blackOverlay);

    await wait(100);
    blackOverlay.style.opacity = '1';

    await wait(3000);

    memLayer.style.display = 'none';
    const endText = document.createElement('div');
    endText.style.cssText = "position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); color:#A62B1F; font-size:40px; font-family:'KaiTi', serif; letter-spacing:10px; z-index:9999; opacity:0; transition:opacity 2s;";
    endText.innerText = "第二章 · 完";
    document.getElementById('stage').appendChild(endText);

    await wait(100);
    endText.style.opacity = '1';
}