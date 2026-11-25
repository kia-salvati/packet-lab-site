/* Packet Lab — reusable teaching widgets. No libraries, no build step.
 *
 *   PacketLab.createLane(el, actors)      animated line of actors that packets fly between
 *   PacketLab.createStepper(el, steps, fn) Back / Next / Play player for a step-by-step story
 *   PacketLab.createScene(el, story)      one persistent 2.5D scene: camera, packets, running metrics, what-if cases
 *   PacketLab.createHexView(el, info, fields, bytes)  hover-to-explain hex dump
 *   PacketLab.createQuiz(el, questions)   step ③ questions: multiple choice that explains every option, or think-then-reveal
 *   PacketLab.markCurrentNav()            draw the course nav (top bar, course map, prev/next) from assets/course.js
 *   PacketLab.course                      the manifest helpers: lessons(), lessonUrl(), progress(), renderIndex(el)
 */
const PacketLab = (() => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function element(tag, className, html) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  /* ── Playback settings (shared by every lane on the page, remembered between visits) ──
   * speed:    multiplier; 1 = the comfortable default, 0.5 = twice as slow
   * stepMode: true = pause before every packet until "Next packet ▶" is clicked
   */
  const BASE_SLOWDOWN = 2.2;            // every duration in the lessons is multiplied by this
  const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];
  const SETTINGS_KEY = "packetlab.playback";
  const settings = loadSettings();
  const settingsListeners = new Set();

  function loadSettings() {
    const defaults = { speed: 1, stepMode: false };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
    } catch (error) {
      return defaults;
    }
  }

  function updateSettings(changes) {
    Object.assign(settings, changes);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (error) { /* private mode */ }
    settingsListeners.forEach((listener) => listener(settings));
  }

  /* Convert a "design" duration (ms) into real time for the current speed. */
  function scaled(ms) { return (ms * BASE_SLOWDOWN) / settings.speed; }
  const pause = (ms) => sleep(scaled(ms));

  /* ── Playback controls under a lane or a scene: 🐢 speed · step-by-step · "Next packet ▶" ──
   * Every widget on the page shares `settings`, so changing the speed under one changes all of them.
   *   const playback = createPlaybackControls();  container.append(playback.element);
   *   await playback.waitForNext()   in step mode: resolves when the learner presses "Next packet ▶"
   *   playback.openGate()            wake a waiting animation (used when it is cancelled)
   *   playback.setHint(text)         short status text next to the button
   *   playback.destroy()             stop listening to the shared settings */
  function createPlaybackControls() {
    const controls = element("div", "lane-controls", `
      <label>🐢 Speed
        <select data-control="speed">${SPEED_OPTIONS.map((speed) =>
          `<option value="${speed}">${speed}×${speed === 1 ? " (normal)" : ""}</option>`).join("")}</select>
      </label>
      <label class="toggle"><input type="checkbox" data-control="step"> Step-by-step (pause before each packet)</label>
      <button class="primary next-packet" data-control="next" hidden>Next packet ▶</button>
      <span class="lane-hint"></span>`);
    const speedSelect = controls.querySelector('[data-control="speed"]');
    const stepToggle = controls.querySelector('[data-control="step"]');
    const nextPacketButton = controls.querySelector('[data-control="next"]');
    const hint = controls.querySelector(".lane-hint");
    let releaseGate = null; // resolves the current "waiting for Next packet" pause

    function syncControls() {
      speedSelect.value = String(settings.speed);
      stepToggle.checked = settings.stepMode;
      nextPacketButton.hidden = !settings.stepMode;
      if (!settings.stepMode && releaseGate) openGate(); // turning step mode off resumes playback
    }
    settingsListeners.add(syncControls);
    syncControls();
    speedSelect.addEventListener("change", () => updateSettings({ speed: Number(speedSelect.value) }));
    stepToggle.addEventListener("change", () => updateSettings({ stepMode: stepToggle.checked }));
    nextPacketButton.addEventListener("click", () => openGate());

    function waitForNext() {
      nextPacketButton.disabled = false;
      nextPacketButton.classList.add("pulse");
      hint.textContent = "⏸ paused, press Next packet";
      return new Promise((resolve) => { releaseGate = resolve; });
    }

    function openGate() {
      const release = releaseGate;
      releaseGate = null;
      nextPacketButton.disabled = true;
      nextPacketButton.classList.remove("pulse");
      hint.textContent = "";
      if (release) release();
    }
    nextPacketButton.disabled = true;

    function destroy() {
      openGate();
      settingsListeners.delete(syncControls);
    }

    return { element: controls, waitForNext, openGate, setHint: (text) => { hint.textContent = text; }, destroy };
  }

  /* ── Lane ──────────────────────────────────────────────
   * actors: [{ id, icon, label, kind? }]   kind "censor" draws a red ring.
   * lane.send(from, to, { layers, fate, duration, caption })
   *   layers: [["IP","l3"],["TCP","l4"],["SNI: youtube.com","l7"]]
   *   fate:   "deliver" (default) | "drop" (dies at the censor) | "forged" (red outline)
   */
  function createLane(container, actors) {
    // Re-creating a lane in the same container (lesson 03 tabs) must retire the old one first,
    // or its settings listener and any paused play() would outlive its removed DOM.
    if (container.packetLane) container.packetLane.destroy();
    container.classList.add("lane");
    container.innerHTML = "";
    const track = element("div", "lane-track");
    const caption = element("div", "lane-caption");
    const playback = createPlaybackControls();
    container.append(track, caption, playback.element);

    const positionById = {};
    const nodeById = {};
    // Neighbouring actors are this far apart; style.css caps actor width at it so labels can't overlap.
    if (actors.length > 1) track.style.setProperty("--actor-slot", `${100 / (actors.length - 1)}%`);
    actors.forEach((actor, index) => {
      const percent = actors.length === 1 ? 50 : (index / (actors.length - 1)) * 100;
      positionById[actor.id] = percent;
      const node = element("div", `actor kind-${actor.kind || "normal"}`,
        `<div class="actor-icon">${actor.icon}</div><div class="actor-label">${actor.label}</div>`);
      node.style.left = `${percent}%`;
      track.append(node);
      nodeById[actor.id] = node;
    });

    const censorId = (actors.find((actor) => actor.kind === "censor") || {}).id;
    let generation = 0; // bump to cancel in-flight animations when the user jumps steps

    /* Packets are centered on their position, so a 500px packet at an end actor would hang
     * 250px past the lane edge and be clipped. style.css therefore sets
     *   left: clamp(lowest allowed center, var(--packet-pos), highest allowed center)
     * and we only move --packet-pos. It is a registered <percentage>, so the transition
     * animates the percentage and the clamp is re-evaluated every frame: the packet stays
     * inside even if the lane resizes mid-flight (window resize, phone rotation, scrollbar). */
    function placePacket(packet, percent) {
      packet.style.setProperty("--packet-pos", `${percent}%`);
    }

    /* The CSS bounds need the packet's half width. It changes when a narrow lane forces the
     * labels to wrap, so keep it updated instead of measuring once. */
    function trackPacketWidth(packet) {
      const updateHalfWidth = () => packet.style.setProperty("--packet-half-width", `${packet.offsetWidth / 2}px`);
      updateHalfWidth();
      const observer = new ResizeObserver(updateHalfWidth);
      observer.observe(packet);
      return observer;
    }

    function removePacket(packet) {
      if (packet.widthObserver) packet.widthObserver.disconnect();
      packet.remove();
    }

    function setCaption(html) { caption.innerHTML = html || ""; }

    function highlight(ids) {
      Object.entries(nodeById).forEach(([id, node]) => node.classList.toggle("active", ids.includes(id)));
    }

    function alarm() {
      const node = nodeById[censorId];
      if (!node) return;
      node.classList.remove("alarm");
      void node.offsetWidth; // restart the CSS animation
      node.classList.add("alarm");
    }

    async function send(fromId, toId, options = {}) {
      const myGeneration = generation;
      const { layers = [["data", "l7"]], fate = "deliver", duration = 1100, caption: text } = options;
      if (text !== undefined) setCaption(text);
      highlight([fromId, toId]);

      const packet = element("div", `packet${fate === "forged" ? " forged" : ""}`);
      layers.forEach(([label, layerClass]) => {
        const part = element("span", layerClass, label);
        packet.append(part);
      });
      track.append(packet); // must be in the DOM before we can measure its width
      packet.widthObserver = trackPacketWidth(packet);
      placePacket(packet, positionById[fromId]);
      void packet.offsetWidth; // force layout so the transition starts from `from`

      const stopAt = fate === "drop" && censorId ? positionById[censorId] : positionById[toId];
      const travelFraction = Math.abs(stopAt - positionById[fromId]) /
                             Math.max(1, Math.abs(positionById[toId] - positionById[fromId]));
      const travelMs = scaled(Math.max(300, duration * travelFraction));
      packet.style.transitionDuration = `${travelMs}ms`;
      placePacket(packet, stopAt);
      await sleep(travelMs + 60);
      if (myGeneration !== generation) { removePacket(packet); return; }

      if (fate === "drop") {
        alarm();
        packet.style.transitionDuration = `${scaled(600)}ms`;
        packet.classList.add("dropped");
        await pause(650);
      } else {
        await pause(400); // linger at the destination so you can read the packet
      }
      removePacket(packet);
    }

    function reset() {
      generation += 1;
      playback.openGate();
      track.querySelectorAll(".packet").forEach(removePacket);
      highlight([]);
      setCaption("");
    }

    /* Retire this lane for good: stop its animations, wake a paused play() so it can see it was
     * cancelled and return, and stop listening to the shared settings. */
    function destroy() {
      reset();
      playback.destroy();
      if (container.packetLane === lane) delete container.packetLane;
    }

    /* A "burst" (e.g. a video stream) is several parallel packets on the same route; it plays
     * as one step. Anything else (a non-parallel packet, or a parallel one on a new route such
     * as the censor's forged reply) is a new event worth pausing before. */
    function continuesBurst(previousAction, action) {
      return Boolean(previousAction && previousAction.parallel && action.parallel &&
                     previousAction.from === action.from && previousAction.to === action.to);
    }

    /* Play a whole sequence; stops by itself if reset() is called meanwhile.
     * actions: [{ from, to, layers, fate, caption, parallel? }]  parallel = don't wait for it
     *          [{ wait: ms }]          pause
     *          [{ caption: "..." }]    change caption only */
    async function play(actions) {
      reset();
      const myGeneration = generation;
      const isCancelled = () => myGeneration !== generation;
      const parallelFlights = [];
      let previousPacket = null;
      let packetsSent = 0;
      for (const action of actions) {
        if (isCancelled()) return;
        if (action.wait) { await pause(action.wait); continue; }
        if (action.caption && !action.from) { setCaption(action.caption); continue; }
        if (settings.stepMode && previousPacket && !continuesBurst(previousPacket, action)) {
          await playback.waitForNext();
          if (isCancelled()) return;
        }
        previousPacket = action;
        packetsSent += 1;
        const flight = send(action.from, action.to, action);
        if (action.parallel) parallelFlights.push(flight);
        else await flight;
      }
      // Packets sent with `parallel` may still be flying; the animation ends when they land.
      await Promise.all(parallelFlights);
      if (isCancelled()) return;
      if (settings.stepMode && packetsSent > 1) {
        playback.setHint("✔ end of this animation");
      }
    }

    const lane = { send, play, reset, setCaption, highlight, alarm, destroy };
    container.packetLane = lane;
    return lane;
  }

  /* ── Stepper ───────────────────────────────────────────
   * steps: [{ title, html, censor? }]  censor = text for the "what the censor sees" box
   * onEnter(step, index) is called whenever a step is shown (run your animation there).
   * Re-creating a stepper in the same container destroys the old one first, so click
   * listeners never stack up.
   */
  function createStepper(container, steps, onEnter) {
    if (container.packetStepper) container.packetStepper.destroy();
    const listeners = new AbortController();
    container.innerHTML = `
      <div class="btn-row">
        <button data-action="back">◀ Back</button>
        <button class="primary" data-action="next">Next ▶</button>
        <button data-action="replay">↻ Replay step</button>
        <button data-action="play">▶▶ Play all</button>
        <span class="stepper-count"></span>
      </div>
      <div class="stepper-panel"><h4></h4><div class="stepper-body"></div></div>`;
    const title = container.querySelector("h4");
    const body = container.querySelector(".stepper-body");
    const counter = container.querySelector(".stepper-count");
    const backButton = container.querySelector('[data-action="back"]');
    const nextButton = container.querySelector('[data-action="next"]');
    let index = 0;
    let autoplay = false;

    async function show(newIndex) {
      index = Math.max(0, Math.min(steps.length - 1, newIndex));
      const step = steps[index];
      title.textContent = step.title;
      body.innerHTML = step.html + (step.censor ? `<div class="censor-view">${step.censor}</div>` : "");
      counter.textContent = `step ${index + 1} / ${steps.length}`;
      backButton.disabled = index === 0;
      nextButton.disabled = index === steps.length - 1;
      await onEnter(step, index);
    }

    container.addEventListener("click", async (event) => {
      const action = event.target.dataset.action;
      if (!action) return;
      if (action !== "play") autoplay = false;
      if (action === "back") show(index - 1);
      if (action === "next") show(index + 1);
      if (action === "replay") show(index);
      if (action === "play") {
        autoplay = true;
        for (let i = 0; i < steps.length && autoplay; i += 1) {
          await show(i);
          await pause(900);
        }
        autoplay = false;
      }
    }, { signal: listeners.signal });

    /* Retire this stepper: stop "Play all" and remove its click listener. */
    function destroy() {
      autoplay = false;
      listeners.abort();
      if (container.packetStepper === stepper) delete container.packetStepper;
    }

    const stepper = { show, destroy };
    container.packetStepper = stepper;
    show(0);
    return stepper;
  }

  /* ── Hex viewer ────────────────────────────────────────
   * bytes:  Uint8Array or hex string
   * fields: [{ name, start, end, meaning, cls, big? }]  (end is exclusive)
   */
  function createHexView(hexContainer, infoContainer, fields, bytes, bytesPerRow = 16) {
    // Re-creating a hex view in the same container replaces the old one (rows and listeners).
    if (hexContainer.packetHexView) {
      hexContainer.packetHexView.destroy();
      hexContainer.innerHTML = "";
    }
    const listeners = new AbortController();
    const data = typeof bytes === "string" ? hexToBytes(bytes) : bytes;
    const fieldOf = new Array(data.length).fill(null);
    fields.forEach((field, fieldIndex) => {
      for (let offset = field.start; offset < field.end; offset += 1) fieldOf[offset] = fieldIndex;
    });

    const byteNodes = [];
    for (let rowStart = 0; rowStart < data.length; rowStart += bytesPerRow) {
      const row = element("div", "row");
      row.append(element("span", "offset", rowStart.toString(16).padStart(4, "0")));
      for (let offset = rowStart; offset < Math.min(rowStart + bytesPerRow, data.length); offset += 1) {
        const field = fields[fieldOf[offset]];
        const node = element("span", `b ${field ? field.cls : ""}${field && field.big ? " big" : ""}`,
          data[offset].toString(16).padStart(2, "0"));
        node.dataset.field = fieldOf[offset] ?? "";
        byteNodes.push(node);
        row.append(node);
      }
      hexContainer.append(row);
    }

    function select(fieldIndex) {
      byteNodes.forEach((node) => node.classList.toggle("on", node.dataset.field === String(fieldIndex)));
      const field = fields[fieldIndex];
      if (!field) return;
      const slice = Array.from(data.slice(field.start, field.end));
      const shown = slice.slice(0, 48).map((b) => b.toString(16).padStart(2, "0")).join(" ");
      const ascii = slice.every((b) => b >= 0x20 && b < 0x7f)
        ? `<div>as text: <code>${String.fromCharCode(...slice)}</code></div>` : "";
      infoContainer.className = `hex-info ${field.cls}`;
      infoContainer.innerHTML = `
        <div class="name">${field.name}</div>
        <div class="muted" style="font-size:12px">bytes ${field.start}–${field.end - 1} (${field.end - field.start} bytes)</div>
        <div class="bytes">${shown}${slice.length > 48 ? " …" : ""}</div>${ascii}
        <div>${field.meaning}</div>`;
    }

    hexContainer.addEventListener("mouseover", (event) => {
      const fieldIndex = event.target.dataset && event.target.dataset.field;
      if (fieldIndex) select(Number(fieldIndex));
    }, { signal: listeners.signal });
    hexContainer.addEventListener("click", (event) => {
      const fieldIndex = event.target.dataset && event.target.dataset.field;
      if (fieldIndex) select(Number(fieldIndex));
    }, { signal: listeners.signal });

    /* Retire this hex view: remove its listeners (the rows stay until something replaces them). */
    function destroy() {
      listeners.abort();
      if (hexContainer.packetHexView === hexView) delete hexContainer.packetHexView;
    }

    const hexView = { select, destroy };
    hexContainer.packetHexView = hexView;
    return hexView;
  }

  /* ── Quiz (step ③ "Check it") ──────────────────────────
   * questions: [
   *   { tag: "what", prompt: "html", options: [{ text: "html", correct: true, explain: "html" }, …] },
   *   { tag: "how",  prompt: "html", reveal: "model answer html", hint?: "html" },   // think, then reveal
   * ]
   * tag = which of the five questions it trains: what | why | where | how | notfor | scenario.
   * A multiple-choice question is answered by clicking (or Enter/Space on) one option. Then EVERY
   * option shows its own explanation, styled right or wrong, and "Try again" clears it.
   * No scores, nothing stored. Re-creating a quiz in the same container destroys the old one.
   */
  const QUIZ_TAGS = {
    what:     { label: "What is it?",       cls: "l3" },
    why:      { label: "Why was it built?", cls: "l4" },
    where:    { label: "Where is it used?", cls: "l2" },
    how:      { label: "How does it work?", cls: "l7" },
    notfor:   { label: "What is it NOT for?", cls: "censor" },
    scenario: { label: "Real scenario",     cls: "warn" },
  };

  function createQuiz(container, questions) {
    if (container.packetQuiz) container.packetQuiz.destroy();
    const listeners = new AbortController();
    const quizId = `quiz-${Math.random().toString(36).slice(2, 8)}`;
    container.classList.add("quiz");
    container.innerHTML = "";

    const usedTags = [...new Set(questions.map((question) => question.tag))];
    const coverage = element("p", "quiz-coverage muted",
      `Covers: ${usedTags.map((tag) => tagChip(tag)).join(" ")} · nothing is saved or scored.`);
    container.append(coverage);

    questions.forEach((question, index) => {
      const questionId = `${quizId}-q${index + 1}`;
      const card = element("section", "quiz-q");
      card.setAttribute("aria-labelledby", `${questionId}-prompt`);
      card.append(element("div", "quiz-head",
        `<span class="quiz-num">Q${index + 1}</span>${tagChip(question.tag)}`));
      const prompt = element("div", "quiz-prompt", question.prompt);
      prompt.id = `${questionId}-prompt`;
      card.append(prompt);
      if (question.options) buildChoice(card, question, questionId);
      else buildReveal(card, question, questionId);
      container.append(card);
    });

    function tagChip(tag) {
      const info = QUIZ_TAGS[tag] || { label: tag, cls: "" };
      return `<span class="chip quiz-tag ${info.cls}">${info.label}</span>`;
    }

    function buildChoice(card, question, questionId) {
      const list = element("div", "quiz-options");
      list.setAttribute("role", "group");
      list.setAttribute("aria-labelledby", `${questionId}-prompt`);
      const status = element("p", "quiz-status");
      status.setAttribute("aria-live", "polite");
      const retry = element("button", "quiz-retry", "↺ Try again");
      retry.type = "button";
      retry.hidden = true;

      const rows = question.options.map((option, optionIndex) => {
        const row = element("div", "quiz-option");
        const button = element("button", "quiz-choice",
          `<span class="quiz-mark" aria-hidden="true">${String.fromCharCode(65 + optionIndex)}</span>
           <span class="quiz-text">${option.text}</span>`);
        button.type = "button";
        button.setAttribute("aria-pressed", "false");
        const explain = element("div", "quiz-explain", option.explain || "");
        explain.id = `${questionId}-o${optionIndex}`;
        explain.hidden = true;
        button.setAttribute("aria-describedby", explain.id);
        row.append(button, explain);
        list.append(row);
        button.addEventListener("click", () => answer(optionIndex), { signal: listeners.signal });
        return { row, button, explain, option };
      });

      function answer(chosenIndex) {
        if (card.classList.contains("answered")) return;
        card.classList.add("answered");
        rows.forEach(({ row, button, explain, option }, optionIndex) => {
          const chosen = optionIndex === chosenIndex;
          row.classList.toggle("chosen", chosen);
          row.classList.add(option.correct ? "right" : "wrong");
          button.setAttribute("aria-pressed", String(chosen));
          button.querySelector(".quiz-mark").textContent = option.correct ? "✔" : "✗";
          explain.hidden = false;
        });
        const right = rows[chosenIndex].option.correct;
        status.className = `quiz-status ${right ? "right" : "wrong"}`;
        status.textContent = right
          ? "✔ Right. Read the other explanations too: each one teaches something."
          : "✗ Not quite. Every option now explains itself; the ✔ one is correct.";
        retry.hidden = false;
      }

      retry.addEventListener("click", () => {
        card.classList.remove("answered");
        rows.forEach(({ row, button, explain }, optionIndex) => {
          row.classList.remove("chosen", "right", "wrong");
          button.setAttribute("aria-pressed", "false");
          button.querySelector(".quiz-mark").textContent = String.fromCharCode(65 + optionIndex);
          explain.hidden = true;
        });
        status.className = "quiz-status";
        status.textContent = "";
        retry.hidden = true;
        rows[0].button.focus();
      }, { signal: listeners.signal });

      card.append(list, status, retry);
    }

    function buildReveal(card, question, questionId) {
      if (question.hint) card.append(element("p", "quiz-hint muted", `💡 Hint: ${question.hint}`));
      const notes = element("textarea", "quiz-notes");
      notes.rows = 2;
      notes.placeholder = "Think first. Type your answer here if it helps (it isn't saved).";
      notes.setAttribute("aria-label", "Your answer (not saved)");
      const button = element("button", "quiz-reveal", "🤔 Reveal the model answer");
      button.type = "button";
      const answerBox = element("div", "quiz-answer", `<strong>Model answer</strong>${question.reveal}`);
      answerBox.id = `${questionId}-answer`;
      answerBox.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", answerBox.id);
      button.addEventListener("click", () => {
        const open = answerBox.hidden;
        answerBox.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
        button.textContent = open ? "🙈 Hide the model answer" : "🤔 Reveal the model answer";
        card.classList.toggle("answered", open);
      }, { signal: listeners.signal });
      card.append(notes, button, answerBox);
    }

    /* Retire this quiz: remove its listeners and its questions. */
    function destroy() {
      listeners.abort();
      container.innerHTML = "";
      if (container.packetQuiz === quiz) delete container.packetQuiz;
    }

    const quiz = { destroy };
    container.packetQuiz = quiz;
    return quiz;
  }

  /* ── Story scene ───────────────────────────────────────
   * One persistent 2.5D picture for a multi-step story across several devices: the camera moves to what
   * matters in each step, packets travel along the links, a strip of metrics adds up (e.g. milliseconds),
   * a side panel says what changed, and "case" steps change one thing so you see cause and effect.
   * The course's animation style everywhere (every former lane is now a scene); createLane stays for old pages.
   *
   *   PacketLab.createScene(container, {
   *     title: "Opening a web page, with a stopwatch",            // text alternative for the picture
   *     nodes: [                                                  // x, y = world units (any scale; ~100 apart works)
   *       { id: "you", kind: "laptop", label: "You", sub: "192.168.1.10", x: 60, y: 300 },
   *       { id: "dns", kind: "resolver", label: "Resolver", sub: "1.1.1.1", x: 300, y: 180 },
   *       { id: "web", kind: "server", label: "Web server", x: 520, y: 300, ghostUntil: 2 },
   *     ],
   *     links: [["you", "dns"], ["you", "web"], { from: "dns", to: "web", style: "tap" }],
   *     metrics: [{ id: "dns", label: "DNS", unit: "ms" }, { id: "tcp", label: "Connect", unit: "ms" }],
   *     total: { label: "Total", unit: "ms" },                    // optional: sums the numeric metrics
   *     steps: [
   *       { title: "Ask for the address", short: "DNS", text: "<p>…</p>", keyIdea: "…",
   *         changed: [["+", "DNS answer"], ["~", "DNS 0 → 20 ms"]],
   *         packets: [{ from: "you", to: "dns", type: "request", label: "A? example.com" },
   *                   { from: "dns", to: "you", type: "response", label: "93.184.215.14" }],
   *         metrics: { dns: 20 }, badge: { kind: "illustrative", text: "made-up round numbers" } },
   *       { kind: "case", title: "Case: far away", short: "Far", reset: true, metrics: { dns: 200 }, … },
   *     ],
   *   });                                                        // returns { show, next, back, replay, pause, resume, state, destroy }
   *
   * nodes[]   kind: laptop | router | switch | isp | cloud | censor | resolver | server | db | box   (picks the art and colour)
   *           tone: l2 | l3 | l4 | l7 | censor | secret | neutral | ok | warn (override the colour) · glyph: short text on top
   *           compact: { x, y } = where the node goes when the stage is narrow (< 520 px, phones): use it to fold a
   *           wide layout into a squarer one so the picture isn't tiny.
   *           ghostUntil: step index (0-based, like `data-step`) where the node first becomes real (ghosted before).
   *           A node named in a step's `show` is ghosted until that step, unless an earlier step `hide`s it (then
   *           `show` only brings it back: it was visible from the start). Otherwise it is visible from the start.
   *           hiddenUntil: step index before which the node AND its links are not drawn at all (no ghost art).
   *           state: "down" = frozen/dead (greyed, with a ✗; its links stay drawn). Per step: `nodeStyles` below.
   * links[]   [from, to] or { from, to, style: "tap" | "blocked" | "narrow", label } (tap = dashed: a copy/mirror port,
   *           e.g. an on-path censor; blocked = red dashed; narrow = thin; label = a small tag on the link, e.g. "MTU 1400").
   *           Packets follow the shortest path along links, or `via: [ids]` when given.
   * steps[]   title · short (timeline name) · kind: "step" | "case" | "recap" · text (html) · keyIdea (html) ·
   *           keyLabel ("Key idea") · censor (html for a 👁 box) · censorLabel (this step's box title) ·
   *           changed: [["+"|"~"|"-", html]] ·
   *           show / hide: [ids] (nodes become real / ghosted again from this step on) · highlight: [ids] ·
   *           camera: { fit: [ids] } or { x, y, zoom } (default: every real node). The camera always grows to
   *           include highlighted nodes and every node a packet of this step passes, so nothing flies off-screen.
   *           A node the frame would slice is pulled in (view ≤ 40 % wider) or else faded out: never half-shown. ·
   *           packets: [{ from, to, via?, type, label, layers?, fate?, until?, dieAt?, hold?, holdAt?, caption?,
   *                       duration?, parallel? } | { wait: ms }]
   *             type: request | response | handshake | encrypted | copy | forged   (colour + legend), plus the neutral
   *               control (a genuine RST/FIN/link event) · refusal (the endpoint says no: 421, TLS alert, 403; amber,
   *               not censor red) · damaged (bad FCS, runt). No type: "request"; with `layers`: a neutral "packet".
   *             layers: [["IP","l3"],["TCP","l4"],["SNI: youtube.com","l7"]] draws the chip as coloured layer
   *               segments, exactly like createLane (html, lane classes); without it: a dot + the one-line label.
   *               On narrow stages only the longest layer shortens with "…".
   *             fate: "drop" (as in lanes: it dies at `until`, else at the first censor on its route, else at its
   *               target, with a ✗ and a fade; a censor there shakes) | "forged" (= type "forged" when no type is given).
   *               To drop at ANY node (a router, a switch, the receiver): `fate: "drop", until: "id"`.
   *             until: node id where the packet stops and fades (a copy that ends at a tap; no ✗ without fate).
   *               `until` = its own `from` (or from === to): a local reject at the sender (zero-length path, shown in place).
   *             dieAt: 0–1 = it dies partway along its flight (0.5 = halfway to where it would stop), ✗ on the link.
   *             hold: ms = it waits at a node, then goes on (an inline censor/firewall inspecting it): at `holdAt`, else
   *               at the first censor on its route, else at the first node after the sender.
   *             caption: html shown under the stage while this packet flies (until the next caption or step).
   *           metrics: { id: number | "text" | { value, tone?, note? } } merged into the running values
   *           (reset: true clears them first; set "total" yourself to override the sum; tone: censor | ok | warn | secret | neutral) ·
   *           labels: { id: "new sub-label" } (kept from then on) | "reset" (back to every node's own `sub`) ·
   *           labelsOnce: { id: "sub-label" } (this step only) · notes: { id: "bubble text" } (this step only) ·
   *           nodeStyles: { id: { state: "down" | "up", tone } } and linkStyles: { "a-b": { style, label } } (either
   *             order of the ids): kept from then on; `null` or `reset: true` clears them ·
   *           keepSubs: true (phones: every node keeps its sub-line this step) ·
   *           badge: { kind: "measured" | "illustrative" | "reported", text }  (be honest about every number)
   * metrics[] { id, label, unit?, bar?: false (not in the stacked bar, nor in the total), hideEmpty?: true (no cell while unset) }
   * options   onStep(step, index) · onPacket(packet, phase, info): phase "start" | "hop" | "hold" | "arrive" | "drop",
   *           info = { node, step, instant } (instant: reduced motion, no flights; every phase still fires once, in order) ·
   *           legend: [types] (default: the types the steps use) · legendLabels: { type: "label" } · start: index ·
   *           censorLabel: "Who can see it" (title of every 👁 box; a step's censorLabel wins) · bar: false (no
   *           stacked bar) · keepSubs: true · compactAspect: number (phone stage width/height; default: fitted to the
   *           `compact` layout, between 1 and 1.35) · minWidth (world units the camera never zooms in past)
   *
   * Labels auto-place (below → above → right → left → shifted below, then without `sub`); one with no free spot
   * is hidden for that step. On compact stages only the step's nodes (highlighted, on a route, or named in its
   * show/hide/labels/notes/nodeStyles) show their `sub`, unless keepSubs.
   * Timelines with more than 10 steps wrap into balanced rows (← → Home End move between steps).
   * Speed, step-by-step mode and "Next packet ▶" are the same shared settings as createLane.
   * prefers-reduced-motion: no camera tween and no flights; each step jumps to its end state (routes drawn).
   * Text alternative: the panel (title, text, what changed) is aria-live; the picture has role="img".
   * Re-creating a scene in the same container destroys the old one first.
   */
  const SCENE_PACKET_TYPES = {
    request:   { label: "request",            tone: "l7" },
    response:  { label: "response",           tone: "l4" },
    handshake: { label: "handshake",          tone: "l3" },
    encrypted: { label: "encrypted data",     tone: "secret" },
    copy:      { label: "copy to the censor", tone: "secret" },
    forged:    { label: "censor / forged",    tone: "censor" },
    control:   { label: "control (RST / FIN / link)", tone: "neutral" },
    refusal:   { label: "refused by the endpoint", tone: "warn" },
    damaged:   { label: "damaged (bad FCS / runt)", tone: "neutral" },
    packet:    { label: "packet",             tone: "neutral" },   // a layered packet with no type
  };
  const SCENE_KIND_TONES = { laptop: "neutral", router: "l2", switch: "l2", isp: "secret", cloud: "secret", censor: "censor",
    resolver: "l7", server: "l3", db: "l4", box: "neutral" };
  const SCENE_TONES = ["l2", "l3", "l4", "l7", "censor", "secret", "neutral", "ok", "warn"];
  const SCENE_STEP_KINDS = { step: "Step", case: "Case", recap: "Recap" };
  const SCENE_BADGES = { measured: "⏱ measured", illustrative: "✎ illustrative", reported: "📰 reported" };
  const SVG_NS = "http://www.w3.org/2000/svg";
  const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Original node art: simple isometric solids, drawn around the node's ground point (cx, cy). */
  const sceneArt = (() => {
    const path = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
    const shape = (cls, d) => `<path class="${cls}" d="${d}"/>`;

    /* A box: footprint rhombus of half-width w (half-depth w/2), raised by h. */
    function isoBox(cx, cy, w, h) {
      const d = w / 2;
      return {
        top: [[cx, cy - d - h], [cx + w, cy - h], [cx, cy + d - h], [cx - w, cy - h]],
        left: [[cx - w, cy - h], [cx, cy + d - h], [cx, cy + d], [cx - w, cy]],
        right: [[cx + w, cy - h], [cx, cy + d - h], [cx, cy + d], [cx + w, cy]],
      };
    }
    const boxSvg = (box) => shape("face-l", path(box.left)) + shape("face-r", path(box.right)) + shape("face-t", path(box.top));

    /* A prism with an n-sided (flattened) top: hexagon for a resolver, octagon for a censor. */
    function prism(cx, cy, r, h, sides, turn) {
      const corners = Array.from({ length: sides }, (_, i) => {
        const angle = turn + (i * 2 * Math.PI) / sides;
        return [cx + r * Math.cos(angle), cy + (r / 2) * Math.sin(angle)];
      });
      let faces = "";
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % sides];
        if ((a[1] + b[1]) / 2 < cy - 0.01) return;                 // a back face: hidden
        const cls = (a[0] + b[0]) / 2 < cx ? "face-l" : "face-r";
        faces += shape(cls, path([[a[0], a[1] - h], [b[0], b[1] - h], [b[0], b[1]], [a[0], a[1]]]));
      });
      return faces + shape("face-t", path(corners.map(([x, y]) => [x, y - h])));
    }

    function topText(cx, cy, text) {
      return text ? `<text class="glyph" x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central">${escapeHtml(text)}</text>` : "";
    }

    const draw = {
      laptop(cx, cy, glyph) {
        const base = isoBox(cx, cy, 38, 6);
        const [backLeft, backTop] = [base.top[3], base.top[0]];
        const lift = 44;
        const screen = [[backLeft[0], backLeft[1]], [backTop[0], backTop[1]], [backTop[0], backTop[1] - lift], [backLeft[0], backLeft[1] - lift]];
        const inset = [[screen[0][0] + 5, screen[0][1] - 5], [screen[1][0] - 5, screen[1][1] - 7],
                       [screen[2][0] - 5, screen[2][1] + 5], [screen[3][0] + 5, screen[3][1] + 7]];
        return boxSvg(base) + shape("face-r", path(screen)) + shape("screen", path(inset)) + topText(cx + 4, cy - 10, glyph);
      },
      router(cx, cy, glyph) {
        const body = isoBox(cx, cy, 34, 13);
        const antenna = (x, y) => `<path class="wire" d="M${x} ${y}L${x} ${y - 24}"/><circle class="led" cx="${x}" cy="${y - 25}" r="2.4"/>`;
        const leds = [0.25, 0.45, 0.65].map((t) => `<circle class="led" cx="${cx + 34 * t}" cy="${cy + 17 * (1 - t) - 6}" r="1.8"/>`).join("");
        return boxSvg(body) + antenna(cx - 18, cy - 22) + antenna(cx + 18, cy - 22) + leds + topText(cx, cy - 13, glyph);
      },
      server(cx, cy, glyph) {
        const tower = isoBox(cx, cy, 28, 62);
        const slots = [14, 28, 42].map((y) => `<path class="wire" d="M${cx - 24} ${cy - y - 2}L${cx - 4} ${cy - y + 8}"/>`).join("");
        const leds = [14, 28, 42].map((y) => `<circle class="led" cx="${cx + 8}" cy="${cy - y + 4}" r="1.8"/>`).join("");
        return boxSvg(tower) + slots + leds + topText(cx, cy - 62, glyph);
      },
      resolver(cx, cy, glyph) { return prism(cx, cy, 36, 26, 6, 0) + topText(cx, cy - 26, glyph ?? "?"); },
      censor(cx, cy, glyph) {
        const body = prism(cx, cy, 34, 30, 8, Math.PI / 8);
        const eye = `<ellipse class="eye" cx="${cx}" cy="${cy - 30}" rx="15" ry="6.5"/><circle class="pupil" cx="${cx}" cy="${cy - 30}" r="3.6"/>`;
        return body + (glyph ? topText(cx, cy - 30, glyph) : eye);
      },
      db(cx, cy, glyph) {
        const [rx, ry, h] = [30, 13, 44];
        const side = `M${cx - rx} ${cy - h}L${cx - rx} ${cy}A${rx} ${ry} 0 0 0 ${cx + rx} ${cy}L${cx + rx} ${cy - h}Z`;
        const bands = [h / 3, (2 * h) / 3].map((y) => `<path class="wire" d="M${cx - rx} ${cy - y}A${rx} ${ry} 0 0 0 ${cx + rx} ${cy - y}"/>`).join("");
        return shape("face-l", side) + bands + `<ellipse class="face-t" cx="${cx}" cy="${cy - h}" rx="${rx}" ry="${ry}"/>` + topText(cx, cy - h, glyph);
      },
      cloud(cx, cy, glyph) {
        const tile = isoBox(cx, cy, 42, 6);
        const puffs = [[-16, -26, 13], [0, -34, 17], [17, -26, 13]].map(([dx, dy, r]) =>
          `<circle class="face-t" cx="${cx + dx}" cy="${cy + dy}" r="${r}"/>`).join("");
        const floor = `<rect class="face-t" x="${cx - 28}" y="${cy - 27}" width="56" height="14" rx="7"/>`;
        return boxSvg(tile) + floor + puffs + topText(cx, cy - 25, glyph);
      },
      box(cx, cy, glyph) { return boxSvg(isoBox(cx, cy, 30, 30)) + topText(cx, cy - 30, glyph); },
      switch(cx, cy, glyph) {                                       // a flat, wide box with a row of ports in front
        const [w, h] = [46, 11];
        const body = isoBox(cx, cy, w, h);
        const ports = [0.16, 0.34, 0.52, 0.7, 0.88].map((t) => {
          const [x, y] = [cx + w * t, cy + (w / 2) * (1 - t) - h / 2];
          return `<path class="port" d="M${x - 3.5} ${y + 0.2}L${x + 3.5} ${y - 3.3}L${x + 3.5} ${y + 1.2}L${x - 3.5} ${y + 4.7}Z"/>`;
        }).join("");
        const leds = [0.3, 0.6].map((t) => `<circle class="led" cx="${cx - w * t}" cy="${cy + (w / 2) * (1 - t) - h / 2}" r="1.8"/>`).join("");
        return boxSvg(body) + ports + leds + topText(cx, cy - h, glyph);
      },
    };
    draw.isp = draw.cloud;
    const draw0 = (kind) => draw[kind] || draw.box;
    /* How far each kind's art reaches from its ground point (world units): used to keep labels off the art
     * and to tell whether the frame cuts a node. */
    const extents = {
      laptop: { side: 38, above: 69, below: 19 }, router: { side: 34, above: 50, below: 17 },
      server: { side: 28, above: 76, below: 14 }, resolver: { side: 36, above: 44, below: 18 },
      censor: { side: 34, above: 47, below: 17 }, db: { side: 30, above: 57, below: 13 },
      cloud: { side: 42, above: 51, below: 21 }, box: { side: 30, above: 45, below: 15 },
      switch: { side: 46, above: 35, below: 24 },
    };
    extents.isp = extents.cloud;
    return { draw: draw0, extent: (kind) => extents[kind] || extents.box };
  })();

  function createScene(container, config) {
    if (container.packetScene) container.packetScene.destroy();
    const listeners = new AbortController();
    const on = (target, type, handler) => target.addEventListener(type, handler, { signal: listeners.signal });
    const sceneId = `scene-${Math.random().toString(36).slice(2, 8)}`;
    const { nodes, steps } = config;
    const links = (config.links || []).map((link) => (Array.isArray(link) ? { from: link[0], to: link[1] } : link));
    const metricDefs = config.metrics || [];
    const totalDef = config.total || null;
    const nodeById = Object.fromEntries(nodes.map((node) => [node.id, node]));

    /* ── DOM ── */
    container.classList.add("scene");
    container.dataset.scene = "";
    container.innerHTML = `
      <div class="scene-metrics" role="group" aria-label="Running numbers"></div>
      <div class="scene-stage">
        <svg class="scene-svg" role="img" aria-labelledby="${sceneId}-alt" preserveAspectRatio="xMidYMid meet">
          <title id="${sceneId}-alt"></title>
          <defs><pattern id="${sceneId}-grid" width="80" height="40" patternUnits="userSpaceOnUse">
            <path class="scene-grid-line" d="M0 20L40 0L80 20L40 40Z"/></pattern></defs>
          <rect x="-4000" y="-4000" width="8000" height="8000" fill="url(#${sceneId}-grid)"/>
          <g class="scene-links"></g><g class="scene-nodes"></g><g class="scene-sparks"></g>
        </svg>
        <div class="scene-overlay" aria-hidden="true"></div>
      </div>
      <div class="scene-under">
        <div class="scene-caption" hidden></div>
        <ul class="scene-legend" aria-label="Packet colours"></ul>
        <div class="scene-buttons">
          <button type="button" data-scene-action="replay">↻ Replay</button>
          <button type="button" data-scene-action="pause" aria-pressed="false">⏸ Pause</button>
        </div>
      </div>
      <aside class="scene-panel">
        <div class="scene-panel-head"><span class="scene-count"></span><span class="scene-kind"></span><span class="scene-badge"></span></div>
        <div class="scene-live" aria-live="polite">
          <h4 class="scene-title"></h4>
          <div class="scene-text"></div>
          <div class="scene-key"></div>
          <div class="scene-censor"></div>
          <div class="scene-changed"></div>
        </div>
        <div class="scene-nav">
          <button type="button" data-scene-action="back">◀ Back</button>
          <button type="button" class="primary" data-scene-action="next">Next ▶</button>
        </div>
      </aside>
      <nav class="scene-timeline" aria-label="Steps of this story"><ol></ol></nav>`;
    const $ = (selector) => container.querySelector(selector);
    const stage = $(".scene-stage"), svg = $(".scene-svg"), overlay = $(".scene-overlay");
    const metricsBox = $(".scene-metrics"), timeline = $(".scene-timeline ol"), captionBox = $(".scene-caption");
    const pauseButton = $('[data-scene-action="pause"]'), backButton = $('[data-scene-action="back"]'), nextButton = $('[data-scene-action="next"]');
    const playback = createPlaybackControls();
    $(".scene-under").after(playback.element);

    /* ── Static drawing: links, nodes, labels, legend, timeline ── */
    const svgElement = (tag, attributes = {}) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      return node;
    };
    let compact = false;                                         // narrow stage: use nodes' `compact` positions
    const at = (id) => { const node = nodeById[id]; return compact && node.compact ? node.compact : node; };
    const linkElements = links.map((link) => {
      const line = svgElement("path", { class: `scene-link${link.style === "tap" ? " is-tap" : ""}` });
      $(".scene-links").append(line);
      const tag = element("div", "scene-linklabel is-off");          // the link's small tag (label / linkStyles)
      overlay.append(tag);
      return { ...link, line, tag, key: `${link.from}-${link.to}`, yek: `${link.to}-${link.from}` };
    });
    /* "a-b" (either order) → the link; unknown keys are reported, so a typo doesn't fail silently. */
    const linkByKey = (key) => {
      const link = linkElements.find((each) => each.key === key || each.yek === key);
      if (!link) console.warn(`createScene: no link "${key}" (linkStyles keys are "from-to")`);
      return link;
    };
    const baseTone = (node) => node.tone || SCENE_KIND_TONES[node.kind] || "neutral";
    const nodeViews = Object.fromEntries(nodes.map((node) => {
      const group = svgElement("g", { class: `scene-node kind-${node.kind || "box"} ${baseTone(node)}` });
      group.dataset.node = node.id;
      $(".scene-nodes").append(group);
      const label = element("div", "scene-label");
      label.dataset.node = node.id;
      const note = element("div", "scene-note");
      note.dataset.node = node.id;
      overlay.append(label, note);
      return [node.id, { group, label, note }];
    }));
    function drawWorld() {
      nodes.forEach((node) => {
        const { x, y } = at(node.id);
        const reach = sceneArt.extent(node.kind);
        const markY = y - reach.above / 2 + 4;                     // "down" mark: over the middle of the art
        nodeViews[node.id].group.innerHTML = `<ellipse class="shadow" cx="${x}" cy="${y + 4}" rx="46" ry="20"/>
          <ellipse class="ring" cx="${x}" cy="${y}" rx="58" ry="27"/>
          <g class="art">${sceneArt.draw(node.kind)(x, y, node.glyph)}</g>
          <g class="down-mark"><circle cx="${x}" cy="${markY}" r="11"/><text x="${x}" y="${markY}" text-anchor="middle" dominant-baseline="central">✗</text></g>`;
      });
      measureArt();
      linkElements.forEach((link) => {
        const [a, b] = [at(link.from), at(link.to)];
        link.line.setAttribute("d", `M${a.x} ${a.y}L${b.x} ${b.y}`);
      });
    }
    const packetType = (packet) => packet.type || (packet.fate === "forged" ? "forged" : packet.layers ? "packet" : "request");
    const toneOf = (packet) => (SCENE_PACKET_TYPES[packetType(packet)] || {}).tone || "neutral";
    const usedTypes = config.legend || [...new Set(steps.flatMap((step) => (step.packets || []).filter((p) => p.type || p.fate === "forged").map(packetType)))];
    const legendLabels = config.legendLabels || {};
    $(".scene-legend").innerHTML = usedTypes.map((type) => {
      const info = SCENE_PACKET_TYPES[type] || { label: type, tone: "neutral" };
      return `<li class="${info.tone} type-${type}"><span class="dot" aria-hidden="true"></span>${legendLabels[type] ?? info.label}</li>`;
    }).join("");
    if (steps.length > 10) {                                      // long stories: balanced rows, not 10 + a few
      timeline.classList.add("is-long");
      timeline.style.setProperty("--tl-cols", String(Math.ceil(steps.length / Math.ceil(steps.length / 10))));
    }
    timeline.innerHTML = steps.map((step, index) => `<li><button type="button" class="scene-tl kind-${step.kind || "step"}"
      data-step="${index}" aria-label="${escapeHtml(`${SCENE_STEP_KINDS[step.kind || "step"]} ${index + 1}: ${step.title}`)}">
      <span class="n">${index + 1}</span><span class="t">${escapeHtml(step.short || step.title)}</span></button></li>`).join("");
    const timelineButtons = [...timeline.querySelectorAll("button")];

    /* ── Story state at each step (worked out once, so jumping around is instant) ── */
    /* `show: [id]` ghosts a node until that step only if no earlier step hid it (then it was visible before). */
    const ghostFrom = Object.fromEntries(nodes.map((node) => {
      const firstShown = steps.findIndex((step) => (step.show || []).includes(node.id));
      const hiddenBefore = firstShown > 0 && steps.slice(0, firstShown).some((step) => (step.hide || []).includes(node.id));
      return [node.id, node.ghostUntil ?? (firstShown >= 0 && !hiddenBefore ? firstShown : 0)];
    }));
    /* Styles kept from step to step: merged in, `null` removes one, `reset: true` starts again from none. */
    const mergeStyles = (previous, step, changes) => {
      const merged = { ...(step.reset ? {} : previous) };
      Object.entries(changes || {}).forEach(([key, value]) => { if (value === null) delete merged[key]; else merged[key] = value; });
      return merged;
    };
    const stepStates = [];
    steps.reduce((previous, step, index) => {
      const hidden = new Set(previous.hidden);
      (step.hide || []).forEach((id) => hidden.add(id));
      (step.show || []).forEach((id) => hidden.delete(id));
      const concealed = new Set(nodes.filter((node) => (node.hiddenUntil || 0) > index).map((node) => node.id));
      const real = new Set(nodes.filter((node) => ghostFrom[node.id] <= index && !hidden.has(node.id) && !concealed.has(node.id)).map((node) => node.id));
      const metrics = { ...(step.reset ? {} : previous.metrics), ...(step.metrics || {}) };
      const labels = step.labels === "reset" ? {} : { ...previous.labels, ...(step.labels || {}) };
      const shownLabels = { ...labels, ...(step.labelsOnce || {}) };
      const nodeStyles = mergeStyles(previous.nodeStyles, step, step.nodeStyles);
      const linkStyles = mergeStyles(previous.linkStyles, step, step.linkStyles);
      const state = { real, hidden, concealed, metrics, labels, shownLabels, nodeStyles, linkStyles };
      stepStates.push(state);
      return state;
    }, { hidden: new Set(), metrics: {}, labels: {}, nodeStyles: {}, linkStyles: {} });

    const metricValue = (raw) => (raw && typeof raw === "object" ? raw : { value: raw });
    const numeric = (raw) => { const { value } = metricValue(raw); return typeof value === "number" ? value : 0; };
    const barMetrics = metricDefs.filter((metric) => metric.bar !== false);   // bar: false = not in the bar, nor the sum
    const totalOf = (metrics) => (metrics.total !== undefined ? metrics.total
      : barMetrics.reduce((sum, metric) => sum + numeric(metrics[metric.id]), 0));
    const barMax = Math.max(1, ...stepStates.map((state) => Math.max(numeric(totalOf(state.metrics)),
      barMetrics.reduce((sum, metric) => sum + numeric(state.metrics[metric.id]), 0))));

    /* ── Routes: shortest path along links (breadth-first), or the packet's own `via` ── */
    let concealedIds = new Set();                                 // hiddenUntil nodes not drawn yet (this step)
    const neighbours = {};
    linkElements.forEach(({ from, to }) => {
      (neighbours[from] ||= []).push(to);
      (neighbours[to] ||= []).push(from);
    });
    function routeOf(packet) {
      if (packet.via) return [packet.from, ...packet.via, packet.to];
      const cameFrom = { [packet.from]: null };
      const queue = [packet.from];
      while (queue.length) {
        const id = queue.shift();
        if (id === packet.to) break;
        (neighbours[id] || []).forEach((next) => {
          if (next in cameFrom || (concealedIds.has(next) && next !== packet.to)) return;   // not through an undrawn node
          cameFrom[next] = id; queue.push(next);
        });
      }
      if (!(packet.to in cameFrom)) return [packet.from, packet.to];   // no link: fly straight
      const route = [];
      for (let id = packet.to; id !== null; id = cameFrom[id]) route.unshift(id);
      return route;
    }
    const linkBetween = (a, b) => linkElements.find((link) => (link.from === a && link.to === b) || (link.from === b && link.to === a));

    /* ── Camera: a viewBox in world units, always with the stage's aspect ratio ── */
    let stageSize = { width: 1, height: 1 };
    let view = { x: 0, y: 0, width: 800, height: 500 };
    let cameraTween = null;
    const LABEL_ROOM = { side: 70, below: 46 };                  // screen px kept free around nodes for labels
    const NODE_EXTENT = { side: 48, above: 82, below: 30 };       // world units the art takes around its ground point

    /* A node's art as a world-space box: the kind's known reach, grown to the drawn art's real bounding box
     * (a glyph or odd art can reach further), so "is it cut?" agrees with what is on screen. */
    let measuredArt = {};
    function measureArt() {
      measuredArt = {};
      nodes.forEach((node) => {
        try {
          const box = nodeViews[node.id].group.querySelector(".art").getBBox();
          if (box.width > 0) measuredArt[node.id] = box;
        } catch (error) { /* not rendered yet (hidden container): the known reach is used */ }
      });
    }
    function artBox(id) {
      const { x, y } = at(id);
      const reach = sceneArt.extent(nodeById[id].kind);
      const box = { left: x - reach.side, right: x + reach.side, top: y - reach.above, bottom: y + reach.below };
      const drawn = measuredArt[id];
      if (drawn) {
        box.left = Math.min(box.left, drawn.x - 1); box.right = Math.max(box.right, drawn.x + drawn.width + 1);
        box.top = Math.min(box.top, drawn.y - 1); box.bottom = Math.max(box.bottom, drawn.y + drawn.height + 1);
      }
      return box;
    }
    /* "Cut" = partly inside the view and partly outside: the one state a node must never be left in. */
    function isCut(frame, id) {
      const box = artBox(id);
      const [right, bottom] = [frame.x + frame.width, frame.y + frame.height];
      const inside = box.left >= frame.x && box.right <= right && box.top >= frame.y && box.bottom <= bottom;
      const outside = box.right <= frame.x || box.left >= right || box.bottom <= frame.y || box.top >= bottom;
      return !inside && !outside;
    }

    /* The camera frames the step's nodes; then any other node the frame would slice in half is pulled in,
     * as long as that widens the view by at most CAMERA_GROWTH. Nodes still cut after that fade out (offstage). */
    const CAMERA_GROWTH = 1.4;
    function cameraFor(index) {
      const step = steps[index];
      const state = stepStates[index];
      const routeIds = (step.packets || []).filter((packet) => packet.from).flatMap(routeOf);
      const camera = step.camera || {};
      const baseIds = camera.fit || (camera.zoom ? [] : [...state.real]);
      const ids = [...new Set([...baseIds, ...routeIds, ...(step.highlight || [])])].filter((id) => nodeById[id] && !state.concealed.has(id));
      let frame = frameAround(ids, camera);
      const widest = frame.width * CAMERA_GROWTH;
      for (let round = 0; round < nodes.length; round += 1) {
        const cut = nodes.map((node) => node.id).filter((id) => !ids.includes(id) && !state.concealed.has(id) && isCut(frame, id));
        if (!cut.length) break;
        const wider = frameAround([...ids, ...cut], camera);
        if (wider.width > widest) break;
        ids.push(...cut);
        frame = wider;
      }
      return frame;
    }

    function frameAround(ids, camera) {
      const drawn = nodes.map((node) => node.id).filter((id) => !concealedIds.has(id));
      const points = (ids.length ? ids : drawn.length ? drawn : nodes.map((node) => node.id)).map(at);
      let left = Math.min(...points.map((n) => n.x)) - NODE_EXTENT.side, right = Math.max(...points.map((n) => n.x)) + NODE_EXTENT.side;
      let top = Math.min(...points.map((n) => n.y)) - NODE_EXTENT.above, bottom = Math.max(...points.map((n) => n.y)) + NODE_EXTENT.below;
      if (camera.zoom) {                                           // explicit camera, grown to include what must show
        const allX = nodes.map((node) => at(node.id).x);
        const worldWidth = Math.max(...allX) - Math.min(...allX) + 2 * NODE_EXTENT.side;
        const width = worldWidth / camera.zoom, height = (width * stageSize.height) / stageSize.width;
        left = Math.min(left, camera.x - width / 2); right = Math.max(right, camera.x + width / 2);
        top = Math.min(top, camera.y - height / 2); bottom = Math.max(bottom, camera.y + height / 2);
      }
      // Labels are fixed-size screen text: reserve their room in px, which costs more world units when zoomed out.
      const sideShare = Math.min(0.6, (2 * LABEL_ROOM.side * (compact ? 0.6 : 1)) / stageSize.width);
      const belowShare = Math.min(0.5, (LABEL_ROOM.below + 12) / stageSize.height);
      const aspect = stageSize.height / stageSize.width;
      const neededHeight = (bottom - top) / (1 - belowShare);
      const width = Math.max((right - left) / (1 - sideShare), neededHeight / aspect, config.minWidth || 320);
      const height = width * aspect;
      // Room for the labels goes under the lowest node; whatever is left over is shared above and below.
      const spare = height - (bottom - top) - height * belowShare;
      return { x: (left + right) / 2 - width / 2, y: top - spare / 2, width, height };
    }

    function applyView(next) {
      view = next;
      svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.width} ${view.height}`);
    }

    let offstageIds = new Set();                                  // nodes the target view would cut: faded out
    function moveCamera(target, animate) {
      offstageIds = new Set(nodes.map((node) => node.id).filter((id) => !concealedIds.has(id) && isCut(target, id)));
      nodes.forEach((node) => nodeViews[node.id].group.classList.toggle("is-offstage", offstageIds.has(node.id)));
      if (!animate || reducedMotion()) { cameraTween = null; applyView(target); container.dataset.camera = "still"; return; }
      cameraTween = { from: { ...view }, to: target, elapsed: 0, duration: scaled(520) };
      container.dataset.camera = "moving";                        // tools/check waits for "still" before measuring
      wake();
    }

    function project(x, y) {
      const scale = stageSize.width / view.width;
      return { left: (x - view.x) * scale, top: (y - view.y) * scale, scale };
    }

    /* ── Animation clock: one requestAnimationFrame loop; it only advances while not paused ── */
    let paused = false, frameRequest = 0, lastFrame = 0;
    const timers = new Set();                                    // { remaining, resolve }
    const flights = new Set();                                   // packets in the air
    function wake() { if (!frameRequest) { lastFrame = performance.now(); frameRequest = requestAnimationFrame(frame); } }
    function frame(now) {
      frameRequest = 0;
      const delta = paused ? 0 : Math.min(100, now - lastFrame);
      lastFrame = now;
      if (cameraTween) {
        cameraTween.elapsed += delta;
        const t = Math.min(1, cameraTween.elapsed / cameraTween.duration);
        const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const { from, to } = cameraTween;
        applyView({ x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease,
          width: from.width + (to.width - from.width) * ease, height: from.height + (to.height - from.height) * ease });
        if (t >= 1) { cameraTween = null; container.dataset.camera = "still"; }
      }
      flights.forEach((flight) => flight.advance(delta));
      timers.forEach((timer) => { timer.remaining -= delta; if (timer.remaining <= 0) { timers.delete(timer); timer.resolve(); } });
      layoutOverlay();
      if (cameraTween || flights.size || timers.size) wake();
    }
    /* Wait `ms` of story time: scaled by the speed setting, frozen while paused. */
    function storyWait(ms) {
      return new Promise((resolve) => { timers.add({ remaining: scaled(ms), resolve }); wake(); });
    }

    /* ── Overlay: node labels, note bubbles and packet chips are HTML (readable at any zoom) ── */
    const placeInside = (size, left, top) => ({                // keep a chip fully inside the stage
      left: Math.max(4, Math.min(stageSize.width - size.width - 4, left)),
      top: Math.max(4, Math.min(stageSize.height - size.height - 4, top)),
    });
    /* Labels auto-place: each tries below its node, then above, right, left and two shifted spots below; then
     * the same without its sub-line ("short"). A spot must sit fully inside the stage and touch neither another
     * label/note nor any node's art. A label with no free spot is hidden (the panel still names every device).
     * Notes go first (they are this step's message), then labels: hot nodes, then real ones, then ghosts. */
    let hotIds = new Set();
    const LABEL_GAP = 3;                                          // screen px between a label and anything else
    const LABEL_SPOTS = ["below", "above", "right", "left", "below-right", "below-left"];
    const NOTE_SPOTS = ["above", "right", "left", "below"];
    function screenBox(id) {
      const box = artBox(id);
      const a = project(box.left, box.top), b = project(box.right, box.bottom);
      return { left: a.left, top: a.top, width: b.left - a.left, height: b.top - a.top };
    }
    function spotRect(spot, art, size) {
      const centre = art.left + art.width / 2, middle = art.top + art.height / 2;
      const { width, height } = size;
      switch (spot) {
        case "above": return { left: centre - width / 2, top: art.top - LABEL_GAP - height, width, height };
        case "right": return { left: art.left + art.width + LABEL_GAP, top: middle - height / 2, width, height };
        case "left": return { left: art.left - LABEL_GAP - width, top: middle - height / 2, width, height };
        case "below-right": return { left: centre - width * 0.15, top: art.top + art.height + LABEL_GAP, width, height };
        case "below-left": return { left: centre - width * 0.85, top: art.top + art.height + LABEL_GAP, width, height };
        default: return { left: centre - width / 2, top: art.top + art.height + LABEL_GAP, width, height };
      }
    }
    const touches = (r, p, pad) => r.left < p.left + p.width + pad && r.left + r.width + pad > p.left &&
      r.top < p.top + p.height + pad && r.top + r.height + pad > p.top;
    const onStage = (r, pad = 2) => r.left >= pad && r.top >= pad &&
      r.left + r.width <= stageSize.width - pad && r.top + r.height <= stageSize.height - pad;
    /* Label sizes, measured once per content/size change (toggling classes every frame would force layouts). */
    function labelSize(label, short) {
      label.sizes ||= {};
      const key = short ? "short" : "full";
      if (!label.sizes[key]) {
        label.classList.toggle("is-short", short);
        label.sizes[key] = { width: label.offsetWidth, height: label.offsetHeight };
      }
      return label.sizes[key];
    }
    const forgetLabelSizes = () => {
      nodes.forEach((node) => { nodeViews[node.id].label.sizes = null; });
      linkElements.forEach((link) => { link.tagSize = null; });
    };
    /* A link's tag sits on the link's middle, or a little to either side / along it; never on art or a label. */
    function placeLinkTags(placed, free, allArt) {
      linkElements.forEach((link) => {
        const { tag } = link;
        const drawn = !concealedIds.has(link.from) && !concealedIds.has(link.to) && !offstageIds.has(link.from) && !offstageIds.has(link.to);
        if (!link.tagHtml || !drawn) { tag.classList.add("is-off"); return; }
        link.tagSize ||= { width: tag.offsetWidth, height: tag.offsetHeight };
        const size = link.tagSize;
        const [a, b] = [at(link.from), at(link.to)];
        const [pa, pb] = [project(a.x, a.y), project(b.x, b.y)];
        const length = Math.hypot(pb.left - pa.left, pb.top - pa.top) || 1;
        const normal = { x: -(pb.top - pa.top) / length, y: (pb.left - pa.left) / length };
        const shift = size.height / 2 + 5;
        const tries = [[0.5, 0], [0.5, shift], [0.5, -shift], [0.38, 0], [0.62, 0], [0.38, shift], [0.62, -shift]];
        let rect = null;
        for (const [t, off] of tries) {
          const centre = { left: pa.left + (pb.left - pa.left) * t + normal.x * off, top: pa.top + (pb.top - pa.top) * t + normal.y * off };
          const candidate = { left: centre.left - size.width / 2, top: centre.top - size.height / 2, ...size };
          if (free(candidate, allArt)) { rect = candidate; break; }
        }
        tag.classList.toggle("is-off", !rect);
        if (!rect) return;
        placed.push(rect);
        tag.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
      });
    }

    function layoutOverlay() {
      flights.forEach((flight) => flight.place());                // packets fly over labels (they don't hide them)
      const placed = [];
      const visible = nodes.filter((node) => !offstageIds.has(node.id) && !concealedIds.has(node.id));
      const arts = Object.fromEntries(visible.map((node) => [node.id, screenBox(node.id)]));
      const inFrame = (id) => arts[id] && onStage(arts[id], -1);  // a node cut by the stage edge keeps no label
      const artsOf = (filter) => visible.filter(filter).map((node) => arts[node.id]);
      const allArt = artsOf(() => true), realArt = artsOf((node) => !nodeViews[node.id].group.classList.contains("is-ghost"));
      const free = (rect, avoid) => onStage(rect) && !placed.some((p) => touches(rect, p, LABEL_GAP)) && !avoid.some((a) => touches(rect, a, 1));
      const moving = Boolean(cameraTween);

      nodes.forEach((node) => {                                    // 1. notes
        const { note } = nodeViews[node.id];
        if (note.hidden) return;
        if (!inFrame(node.id)) { note.classList.add("is-off"); return; }
        const size = { width: note.offsetWidth, height: note.offsetHeight };
        let rect = NOTE_SPOTS.map((spot) => spotRect(spot, arts[node.id], size)).find((r) => free(r, allArt));
        if (!rect) {                                               // no clean spot: above, kept inside, may touch art
          const above = spotRect("above", arts[node.id], size);
          const kept = { ...above, ...placeInside(size, above.left, above.top) };
          if (!placed.some((p) => touches(kept, p, LABEL_GAP))) rect = kept;
        }
        note.classList.toggle("is-off", !rect);
        note.rect = rect;                                          // packets near this node keep off it
        if (!rect) return;
        placed.push(rect);
        note.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
      });

      placeLinkTags(placed, free, allArt);                         // 2. link tags (MTU, delay…)
      const rank = (node) => (hotIds.has(node.id) ? 0 : nodeViews[node.id].group.classList.contains("is-ghost") ? 2 : 1);
      [...nodes].sort((a, b) => rank(a) - rank(b)).forEach((node) => {   // 3. labels
        const { label } = nodeViews[node.id];
        if (!inFrame(node.id)) { label.classList.add("is-off"); return; }
        const hasSub = Boolean(label.querySelector("span"));
        const tries = [];
        [[false, allArt], [true, allArt], [false, realArt], [true, realArt]].forEach(([short, avoid]) => {
          if (short && !hasSub) return;
          LABEL_SPOTS.forEach((spot) => tries.push({ short, avoid, spot }));
        });
        if (moving && label.choice) tries.unshift(...tries.filter((t) => t.short === label.choice.short && t.spot === label.choice.spot));
        let chosen = null;
        for (const attempt of tries) {
          const rect = spotRect(attempt.spot, arts[node.id], labelSize(label, attempt.short));
          if (free(rect, attempt.avoid)) { chosen = { ...attempt, rect }; break; }
        }
        label.classList.toggle("is-short", Boolean(chosen && chosen.short));
        label.classList.toggle("is-off", !chosen);
        label.choice = chosen;
        if (!chosen) return;
        placed.push(chosen.rect);
        label.dataset.spot = chosen.spot;
        label.style.transform = `translate(${chosen.rect.left}px, ${chosen.rect.top}px)`;
      });
    }

    /* ── Packets ── */
    /* Where a packet's flight ends: `until`, else (fate "drop") the first censor on its route, else its target.
     * `until` = the sender itself (or from === to) is a zero-length path: a local reject, shown in place. */
    function stopIndexOf(packet, route) {
      if (packet.until) {
        const at = route.indexOf(packet.until);
        return at >= 0 ? at : Math.min(1, route.length - 1);
      }
      if (packet.fate === "drop") {
        const censorAt = route.findIndex((id, i) => i > 0 && nodeById[id] && nodeById[id].kind === "censor");
        if (censorAt > 0) return censorAt;
      }
      return route.length - 1;
    }
    /* Where a `hold` waits: `holdAt`, else the first censor after the sender, else the first node after it. */
    function holdIndexOf(packet, route, stopIndex) {
      if (!packet.hold || stopIndex < 1) return -1;
      if (packet.holdAt) { const at = route.indexOf(packet.holdAt); return at > 0 && at <= stopIndex ? at : -1; }
      const censorAt = route.findIndex((id, i) => i > 0 && i <= stopIndex && nodeById[id] && nodeById[id].kind === "censor");
      return censorAt > 0 ? censorAt : 1;
    }
    const dieFraction = (packet) => (packet.dieAt === undefined ? 1 : Math.max(0.05, Math.min(1, Number(packet.dieAt) || 0.5)));
    /* A lane-style layered chip: [["IP","l3"],["TCP","l4"],["SNI: youtube.com","l7"]]; the longest layer
     * is the one that shortens with "…" when the stage is narrow. */
    function chipContent(packet) {
      if (!Array.isArray(packet.layers) || !packet.layers.length) return `<span class="dot"></span>${packet.label || ""}`;
      const textLength = (html) => String(html).replace(/<[^>]+>/g, "").length;
      const longest = packet.layers.reduce((best, layer, i) => (textLength(layer[0]) > textLength(packet.layers[best][0]) ? i : best), 0);
      return packet.layers.map(([html, layerClass], i) =>                // html, as in createLane
        `<span class="layer ${layerClass || "neutral"}${i === longest ? " is-long" : ""}">${html}</span>`).join("");
    }

    /* The page's onPacket hook (live counters…): never allowed to break the scene. */
    function report(packet, phase, node, instant) {
      if (!config.onPacket) return;
      try { config.onPacket(packet, phase, { node, step: index, instant: Boolean(instant) }); }
      catch (error) { console.error(error); }
    }
    /* The per-packet caption under the stage: the newest one stays until the next caption or step. */
    function setCaption(html, live) {
      captionBox.hidden = !html;
      captionBox.innerHTML = html || "";
      captionBox.classList.toggle("is-live", Boolean(live));
    }

    function launch(packet, generationAtStart) {
      const route = routeOf(packet);
      const points = route.map(at);
      const stopIndex = stopIndexOf(packet, route);
      const dieAt = dieFraction(packet);
      const dies = packet.fate === "drop" || dieAt < 1;
      const legs = [];
      let routeLength = 0;
      for (let i = 0; i < stopIndex; i += 1) {
        const [a, b] = [points[i], points[i + 1]];
        const leg = { a, b, length: Math.hypot(b.x - a.x, b.y - a.y), link: linkBetween(route[i], route[i + 1]), start: routeLength };
        legs.push(leg);
        routeLength += leg.length;
      }
      const local = legs.length === 0;                               // rejected at the sender: shown in place
      const length = routeLength || 1;
      const fullTime = scaled(packet.duration || (local ? 700 : Math.min(2200, 520 + length * 1.5)));
      const travelTime = local ? fullTime : fullTime * dieAt;
      const flown = length * dieAt;                                 // distance it covers before it lands or dies
      const holdIndex = local ? -1 : holdIndexOf(packet, route, stopIndex);
      const holdDistance = holdIndex > 0 ? legs[holdIndex - 1].start + legs[holdIndex - 1].length : 0;
      const holdTime = holdIndex > 0 && holdDistance <= flown + 0.01 ? scaled(packet.hold) : 0;
      const holdStart = (holdDistance / length) * fullTime;
      const endTime = travelTime + holdTime;
      const hops = route.slice(1, stopIndex).map((id, i) => ({ id, distance: legs[i].start + legs[i].length, done: false }))
        .filter((hop) => hop.distance <= flown + 0.01);
      const type = packetType(packet);
      const tone = toneOf(packet);
      const chip = element("div", `scene-packet ${tone} type-${type}${packet.layers ? " has-layers" : ""}${local ? " is-local" : ""}`, chipContent(packet));
      if (packet.layers && packet.label) chip.title = packet.label;
      const spark = svgElement("circle", { class: `scene-spark ${tone} type-${type}`, r: 6 });
      overlay.append(chip);
      $(".scene-sparks").append(spark);
      if (route[0] && nodeById[route[0]].kind === "censor" && type === "forged") alarm(route[0]);
      if (packet.caption) setCaption(packet.caption, true);
      report(packet, "start", route[0]);
      return new Promise((resolve) => {
        const flight = { elapsed: 0, done: false, ended: false };
        /* Distance flown at this moment: linear in time, frozen while it is held. */
        const distanceNow = () => {
          let time = flight.elapsed;
          if (holdTime && time > holdStart) time = time < holdStart + holdTime ? holdStart : time - holdTime;
          return Math.min(flown, (time / fullTime) * length);
        };
        flight.position = () => {
          let distance = distanceNow();
          for (const leg of legs) {
            if (distance <= leg.length || leg === legs[legs.length - 1]) {
              const t = leg.length ? Math.min(1, distance / leg.length) : 1;
              return { x: leg.a.x + (leg.b.x - leg.a.x) * t, y: leg.a.y + (leg.b.y - leg.a.y) * t, leg };
            }
            distance -= leg.length;
          }
          return { x: points[0].x, y: points[0].y, leg: null };
        };
        flight.advance = (delta) => {
          if (generationAtStart !== generation) { finish(); return; }
          flight.elapsed += delta;
          const { leg } = flight.position();
          legs.forEach((each) => each.link && each.link.line.classList.toggle("is-live", each === leg));
          const distance = distanceNow();
          hops.forEach((hop) => { if (!hop.done && distance >= hop.distance - 0.01) { hop.done = true; report(packet, "hop", hop.id); } });
          const holding = holdTime > 0 && flight.elapsed >= holdStart && flight.elapsed < holdStart + holdTime;
          if (holding && !flight.held) { flight.held = true; report(packet, "hold", route[holdIndex]); }
          chip.classList.toggle("is-held", holding);
          if (holdIndex > 0) nodeViews[route[holdIndex]].group.classList.toggle("is-inspecting", holding);
          if (flight.elapsed >= endTime + scaled(dies ? 900 : packet.until ? 520 : 260)) finish();
          else if (flight.elapsed >= endTime && !flight.ended) {
            flight.ended = true;
            const where = dieAt < 1 ? null : route[stopIndex];
            if (dies) {
              chip.classList.add("is-dead");                       // ✗, then it fades where it died
              chip.insertAdjacentHTML("afterbegin", '<span class="x" aria-hidden="true">✗</span>');
              spark.classList.add("is-dead");
              if (where && nodeById[where] && nodeById[where].kind === "censor") alarm(where);
            } else chip.classList.add(packet.until ? "is-dropped" : "is-landed");
            report(packet, dies ? "drop" : "arrive", where);
          }
        };
        /* The chip floats above its point; near the sender, the target or a hold it rises above that node's art,
         * so it never sits on the node or its label at take-off and landing. */
        const nearIds = [...new Set([route[0], route[stopIndex], holdIndex > 0 ? route[holdIndex] : null].filter(Boolean))];
        flight.place = () => {
          const { x, y } = flight.position();
          const scale = stageSize.width / view.width;
          const halfChip = (chip.offsetHeight / 2 + 3) / scale;
          let lift = 24;
          nearIds.forEach((id) => {
            const node = at(id);
            const reach = artBox(id);
            const weight = Math.max(0, 1 - Math.hypot(x - node.x, y - node.y) / Math.max(60, (reach.right - reach.left) * 1.1));
            const smooth = weight * weight * (3 - 2 * weight);
            lift = Math.max(lift, (node.y - reach.top + halfChip) * smooth + 24 * (1 - smooth));
          });
          const point = project(x, y - lift);
          spark.setAttribute("cx", x); spark.setAttribute("cy", y);
          const size = { width: chip.offsetWidth, height: chip.offsetHeight };
          let spot = placeInside(size, point.left - size.width / 2, point.top - size.height / 2);
          // A note on a node it is at (held, leaving, landing) is the step's message: the chip goes above it.
          nearIds.forEach((id) => {
            const { note } = nodeViews[id];
            const box = note.rect;
            if (note.hidden || !box || note.classList.contains("is-off") || !touches({ ...spot, ...size }, box, 2)) return;
            const above = box.top - size.height - 4;
            spot = above >= 4 ? { left: spot.left, top: above } : spot;
          });
          chip.style.transform = `translate(${spot.left}px, ${spot.top}px)`;
        };
        function finish() {
          if (flight.done) return;
          flight.done = true;
          flights.delete(flight);
          if (holdIndex > 0) nodeViews[route[holdIndex]].group.classList.remove("is-inspecting");
          legs.forEach((leg) => {
            if (!leg.link) return;
            leg.link.line.classList.remove("is-live");
            if (generationAtStart === generation && leg.start < flown) leg.link.line.setAttribute("data-trail", tone);
          });
          if (generationAtStart === generation) captionBox.classList.remove("is-live");
          chip.remove(); spark.remove();
          resolve();
        }
        flights.add(flight);
        wake();
      });
    }

    function alarm(id) {
      const group = nodeViews[id].group;
      group.classList.remove("is-alarm");
      void group.getBoundingClientRect();
      group.classList.add("is-alarm");
    }

    /* Draw a step's routes at once (reduced motion, or after a jump): the end state of its flights. */
    function drawTrails(step) {
      const captions = [];
      (step.packets || []).filter((packet) => packet.from).forEach((packet) => {
        const route = routeOf(packet);
        const stop = stopIndexOf(packet, route);
        const tone = toneOf(packet);
        const dieAt = dieFraction(packet);
        const lengths = route.slice(0, stop).map((id, i) => { const [a, b] = [at(id), at(route[i + 1])]; return Math.hypot(b.x - a.x, b.y - a.y); });
        const flown = lengths.reduce((sum, each) => sum + each, 0) * dieAt;
        let start = 0;
        for (let i = 0; i < stop; i += 1) {
          const link = linkBetween(route[i], route[i + 1]);
          if (link && start < flown) link.line.setAttribute("data-trail", tone);
          start += lengths[i];
        }
        if (packet.caption) captions.push(packet.caption);
        // The same story for the page's hook (counters stay right with reduced motion or a jump).
        report(packet, "start", route[0], true);
        let reached = 0;
        route.slice(1, stop).forEach((id, i) => {
          reached += lengths[i];
          if (reached > flown + 0.01) return;
          report(packet, "hop", id, true);
          if (holdIndexOf(packet, route, stop) === i + 1) report(packet, "hold", id, true);
        });
        if (stop > 0 && holdIndexOf(packet, route, stop) === stop && dieAt === 1) report(packet, "hold", route[stop], true);
        const dies = packet.fate === "drop" || dieAt < 1;
        report(packet, dies ? "drop" : "arrive", dieAt < 1 ? null : route[stop], true);
      });
      if (captions.length) setCaption(captions.length === 1 ? captions[0] : `<ol>${captions.map((c) => `<li>${c}</li>`).join("")}</ol>`, false);
    }

    /* ── Rendering one step: panel, metrics, nodes, camera; then its packets ── */
    let index = -1, generation = 0, playing = false;
    function setState(name) { container.dataset.sceneState = name; }

    function renderMetrics(state, previous) {
      const cells = metricDefs.map((metric) => {
        const raw = state.metrics[metric.id];
        const { value, tone, note } = metricValue(raw);
        if (metric.hideEmpty && (value === undefined || value === null || value === "")) return "";   // not set yet
        const was = previous ? metricValue(previous.metrics[metric.id]).value : undefined;
        const shown = value === undefined || value === null ? "–" : (typeof value === "number" ? `${value} ${metric.unit || ""}` : value);
        return `<div class="scene-metric ${tone || ""}${previous && was !== value ? " is-changed" : ""}" data-metric="${metric.id}">
          <span class="k">${escapeHtml(metric.label)}</span><span class="v">${shown}</span>${note ? `<span class="n">${note}</span>` : ""}</div>`;
      });
      if (totalDef) {
        const { value, tone, note } = metricValue(totalOf(state.metrics));
        const shown = typeof value === "number" ? (value ? `${value} ${totalDef.unit || ""}` : "–") : value;
        cells.push(`<div class="scene-metric is-total ${tone || ""}"><span class="k">${escapeHtml(totalDef.label || "Total")}</span>
          <span class="v">${shown}</span>${note ? `<span class="n">${note}</span>` : ""}</div>`);
      }
      const segments = barMetrics.map((metric, position) => {
        const amount = numeric(state.metrics[metric.id]);
        const { tone } = metricValue(state.metrics[metric.id]);
        return amount ? `<span class="seg seg-${position} ${tone || ""}" style="width:${(100 * amount) / barMax}%" title="${escapeHtml(metric.label)}"></span>` : "";
      }).join("");
      const bar = barMetrics.length && config.bar !== false;
      metricsBox.innerHTML = cells.join("") + (bar ? `<div class="scene-bar" aria-hidden="true">${segments}</div>` : "");
      metricsBox.hidden = !metricsBox.children.length;
    }

    function renderPanel(step, position) {
      const kind = step.kind || "step";
      $(".scene-count").textContent = `Step ${position + 1} / ${steps.length}`;
      $(".scene-kind").className = `scene-kind kind-${kind}`;
      $(".scene-kind").textContent = kind === "step" ? "" : SCENE_STEP_KINDS[kind];
      const badge = step.badge;
      $(".scene-badge").className = `scene-badge${badge ? ` is-${badge.kind}` : ""}`;
      $(".scene-badge").innerHTML = badge ? `${SCENE_BADGES[badge.kind] || ""}${badge.text ? ` · ${badge.text}` : ""}` : "";
      $(".scene-title").innerHTML = step.title;
      $(".scene-text").innerHTML = step.text || "";
      $(".scene-key").innerHTML = step.keyIdea ? `<strong>${step.keyLabel || "💡 Key idea"}</strong>${step.keyIdea}` : "";
      $(".scene-key").hidden = !step.keyIdea;
      const censorLabel = step.censorLabel ?? config.censorLabel;      // e.g. "Who can see it" (a LAN, a sniffer…)
      $(".scene-censor").innerHTML = step.censor
        ? `<div class="censor-view"${censorLabel ? ` data-label="${escapeHtml(censorLabel)}"` : ""}>${step.censor}</div>` : "";
      const signs = { "+": ["add", "+", "added"], "~": ["mod", "~", "changed"], "-": ["del", "−", "removed"], "−": ["del", "−", "removed"] };
      $(".scene-changed").innerHTML = step.changed && step.changed.length ? `<h5>What changed</h5><ul>${step.changed.map(([sign, html]) => {
        const [cls, symbol, word] = signs[sign] || signs["~"];
        return `<li class="${cls}"><span class="sign" aria-hidden="true">${symbol}</span><span class="sr-only">${word}: </span><span>${html}</span></li>`;
      }).join("")}</ul>` : "";
      backButton.disabled = position === 0;
      nextButton.disabled = position === steps.length - 1;
      nextButton.textContent = position < steps.length - 1 ? `Next: ${steps[position + 1].short || "next"} ▶` : "Next ▶";
      timelineButtons.forEach((button, i) => {
        button.classList.toggle("is-done", i < position);
        if (i === position) button.setAttribute("aria-current", "step"); else button.removeAttribute("aria-current");
      });
      $(`#${sceneId}-alt`).textContent = `${config.title || "Story scene"}. Step ${position + 1} of ${steps.length}: ${
        step.title.replace(/<[^>]+>/g, "")}. The panel next to the picture describes it.`;
    }

    function renderNodes(step, state) {
      concealedIds = state.concealed;
      const packetIds = new Set((step.packets || []).filter((p) => p.from).flatMap(routeOf));
      hotIds = new Set([...(step.highlight || []), ...packetIds]);
      // "Named" in this step: these keep their sub-line on phones, even as ghosts.
      const labelKeys = (value) => (value && typeof value === "object" ? Object.keys(value) : []);
      const namedIds = new Set([...hotIds, ...(step.show || []), ...(step.hide || []), ...labelKeys(step.labels),
        ...labelKeys(step.labelsOnce), ...labelKeys(step.notes), ...labelKeys(step.nodeStyles)]);
      container.classList.toggle("keeps-subs", Boolean(step.keepSubs ?? config.keepSubs));
      nodes.forEach((node) => {
        const { group, label, note } = nodeViews[node.id];
        const real = state.real.has(node.id);
        const concealed = state.concealed.has(node.id);
        const style = state.nodeStyles[node.id] || {};
        const tone = SCENE_TONES.includes(style.tone) ? style.tone : baseTone(node);
        const down = (style.state ?? node.state) === "down";
        SCENE_TONES.forEach((each) => group.classList.toggle(each, each === tone));
        group.classList.toggle("is-ghost", !real);
        group.classList.toggle("is-hidden", concealed);
        group.classList.toggle("is-down", down);
        group.classList.toggle("is-hot", (step.highlight || []).includes(node.id));
        group.classList.toggle("is-focus", real && hotIds.has(node.id));
        group.classList.remove("is-alarm", "is-inspecting");
        const sub = state.shownLabels[node.id] ?? node.sub;
        label.className = `scene-label${real ? "" : " is-ghost"}${hotIds.has(node.id) ? " is-hot" : ""}${
          namedIds.has(node.id) ? " is-named" : ""}${down ? " is-down" : ""}${concealed ? " is-off" : ""}`;
        label.innerHTML = `<b>${node.label}</b>${sub ? `<span>${sub}</span>` : ""}`;
        const noteHtml = concealed ? "" : (step.notes || {})[node.id];
        note.hidden = !noteHtml;
        note.className = `scene-note ${tone}`;
        note.innerHTML = noteHtml || "";
      });
      linkElements.forEach((link) => {
        const style = { style: link.style, label: link.label };
        const override = Object.entries(state.linkStyles).find(([key]) => key === link.key || key === link.yek);
        if (override) Object.assign(style, override[1]);
        const concealed = state.concealed.has(link.from) || state.concealed.has(link.to);
        link.line.classList.toggle("is-hidden", concealed);
        link.line.classList.toggle("is-ghost", !(state.real.has(link.from) && state.real.has(link.to)));
        ["tap", "blocked", "narrow"].forEach((kind) => link.line.classList.toggle(`is-${kind}`, style.style === kind));
        link.line.removeAttribute("data-trail");
        link.line.classList.remove("is-live");
        link.tagHtml = style.label || "";
        link.tag.innerHTML = link.tagHtml;
        link.tag.className = `scene-linklabel${style.style ? ` is-${style.style}` : ""}${link.tagHtml ? "" : " is-off"}`;
      });
      forgetLabelSizes();
    }
    /* Report linkStyles keys that match no link, once. */
    steps.forEach((step) => Object.keys(step.linkStyles || {}).forEach(linkByKey));

    async function show(newIndex, { animate = true } = {}) {
      const target = Math.max(0, Math.min(steps.length - 1, newIndex));
      const previous = index >= 0 ? stepStates[index] : null;
      const step = steps[target];
      generation += 1;
      const myGeneration = generation;
      flights.forEach((flight) => flight.advance(0));             // retire flights of the old step
      timers.forEach((timer) => timer.resolve());
      timers.clear();
      playback.openGate();
      index = target;
      container.dataset.step = String(index);
      renderPanel(step, index);
      renderMetrics(stepStates[index], previous);
      renderNodes(step, stepStates[index]);
      setCaption("", false);
      moveCamera(cameraFor(index), animate && previous !== null);
      layoutOverlay();
      if (config.onStep) config.onStep(step, index);
      await play(step, myGeneration);
    }

    async function play(step, myGeneration) {
      const packets = step.packets || [];
      if (reducedMotion() || !packets.length) {
        playing = false;
        drawTrails(step);
        setState("idle");
        return;
      }
      playing = true;
      setState("playing");
      if (cameraTween) await storyWait(560);                     // let the camera arrive first
      const inAir = [];
      let sent = 0;
      for (const packet of packets) {
        if (myGeneration !== generation) return;
        if (packet.wait) { await storyWait(packet.wait); continue; }
        if (settings.stepMode && sent > 0) {
          setState("waiting");
          await playback.waitForNext();
          if (myGeneration !== generation) return;
          setState("playing");
        }
        sent += 1;
        const flight = launch(packet, myGeneration);
        if (packet.parallel) inAir.push(flight); else await flight;
      }
      await Promise.all(inAir);
      if (myGeneration !== generation) return;
      playing = false;
      if (settings.stepMode && sent > 1) playback.setHint("✔ end of this step");
      setState("idle");
    }

    function setPaused(value) {
      paused = value;
      pauseButton.setAttribute("aria-pressed", String(paused));
      pauseButton.textContent = paused ? "▶ Resume" : "⏸ Pause";
      container.classList.toggle("is-paused", paused);
      if (!paused) wake();
    }

    /* ── Wiring ── */
    on(container, "click", (event) => {
      const button = event.target.closest("button");
      if (!button || !container.contains(button)) return;
      const action = button.dataset.sceneAction;
      if (button.dataset.step !== undefined) { setPaused(false); show(Number(button.dataset.step)); }
      else if (action === "back") { setPaused(false); show(index - 1); }
      else if (action === "next") { setPaused(false); show(index + 1); }
      else if (action === "replay") { setPaused(false); show(index, { animate: false }); }
      else if (action === "pause") setPaused(!paused);
    });
    on(timeline, "keydown", (event) => {                          // ← → move between timeline buttons
      const at = timelineButtons.indexOf(document.activeElement);
      if (at < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: timelineButtons.length - 1 }[event.key];
      const button = timelineButtons[Math.max(0, Math.min(timelineButtons.length - 1, to))];
      button.focus();
      button.click();
    });
    /* Phones: the stage's height follows the compact layout (a wide, flat layout gets a shorter stage, so there's
     * less empty room under the nodes); never taller than the CSS square. config.compactAspect forces a ratio. */
    function compactAspect() {
      if (typeof config.compactAspect === "number") return config.compactAspect;
      const points = nodes.map((node) => node.compact || node);
      const width = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)) + 2 * NODE_EXTENT.side;
      const height = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)) + NODE_EXTENT.above + NODE_EXTENT.below;
      const stageWidth = stageSize.width || 360;
      const sideShare = Math.min(0.6, (2 * LABEL_ROOM.side * 0.6) / stageWidth);
      let ratio = 1;
      for (let round = 0; round < 4; round += 1) {                 // the label room below depends on the height
        const belowShare = Math.min(0.5, (LABEL_ROOM.below + 12) / (stageWidth / ratio));
        ratio = (width / (1 - sideShare)) / (height / (1 - belowShare));
        ratio = Math.max(1, Math.min(1.35, ratio));
      }
      return Math.round(ratio * 100) / 100;
    }
    function setCompact(value, force = false) {
      if (value === compact && !force) return;
      compact = value;
      container.classList.toggle("is-compact", compact);
      stage.style.aspectRatio = compact ? String(compactAspect()) : "";
      drawWorld();
      forgetLabelSizes();
    }
    const resizeObserver = new ResizeObserver(() => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const changed = Math.abs(rect.width - stageSize.width) > 0.5 || Math.abs(rect.height - stageSize.height) > 0.5;
      stageSize = { width: rect.width, height: rect.height };
      setCompact(rect.width < 520);
      if (changed) { measureArt(); forgetLabelSizes(); }          // e.g. a scene in a tab that just became visible
      if (changed && index >= 0) { moveCamera(cameraFor(index), false); layoutOverlay(); }
    });
    resizeObserver.observe(stage);

    function destroy() {
      generation += 1;
      listeners.abort();
      resizeObserver.disconnect();
      if (frameRequest) cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      flights.clear();
      timers.forEach((timer) => timer.resolve());
      timers.clear();
      playback.destroy();
      if (container.packetScene === scene) delete container.packetScene;
    }

    const scene = {
      show, destroy, steps,
      next: () => show(index + 1), back: () => show(index - 1), replay: () => show(index, { animate: false }),
      pause: () => setPaused(true), resume: () => setPaused(false),
      state: () => ({ index, playing, paused, packetsInAir: flights.size }),
    };
    container.packetScene = scene;
    const rect = stage.getBoundingClientRect();
    stageSize = { width: rect.width || 600, height: rect.height || 400 };
    setCompact(stageSize.width < 520, true);
    setState("idle");
    show(config.start || 0, { animate: false });
    if (document.fonts) document.fonts.ready.then(() => { if (container.packetScene === scene) { measureArt(); forgetLabelSizes(); layoutOverlay(); } });
    return scene;
  }

  function hexToBytes(hex) {
    const clean = hex.replace(/\s+/g, "");
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.substr(i * 2, 2), 16);
    return out;
  }

  /* ── Course navigation, drawn from assets/course.js (window.PACKETLAB_COURSE) ──
   * Pages only carry placeholders, so adding a lesson never means editing other pages:
   *   <nav class="topbar" data-course-nav></nav>           compact top bar + the "☰ Course map" drawer
   *   <div class="next-prev" data-course-pager>…</div>    bottom prev/next; its static links are the fallback
   *   <div data-course-index>…</div>                      (index.html) parts → chapters → lesson cards
   * If course.js failed to load, the top bar falls back to "brand + course index" and pagers keep
   * their static links. Links are absolute URLs built from where lab.js lives, so they are right
   * from index.html and from lessons/ alike (and over file://). */
  const COURSE_ROOT = (() => {
    const script = document.currentScript;   // valid while lab.js is first evaluated
    return script && script.src ? new URL("../", script.src) : new URL("./", location.href);
  })();
  const STATUS_INFO = {
    "new-template": { css: "is-ready", badge: "✓ ready", label: "ready, in the new 4-step format" },
    "old-format": { css: "is-old", badge: "older format", label: "works, older format: will be upgraded" },
    planned: { css: "is-planned", badge: "planned", label: "planned, not written yet" },
  };

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  }

  function courseData() {
    const course = window.PACKETLAB_COURSE;
    return course && Array.isArray(course.chapters) ? course : null;
  }

  /* Every lesson in learning order, each with a link back to its chapter. */
  function courseLessons() {
    const course = courseData();
    if (!course) return [];
    return course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter })));
  }

  const courseIndexUrl = () => new URL("index.html", COURSE_ROOT).href;
  const lessonUrl = (lesson) => new URL(`lessons/${lesson.file}`, COURSE_ROOT).href;
  const statusOf = (lesson) => STATUS_INFO[lesson.status] || STATUS_INFO.planned;
  const isOpenable = (lesson) => Boolean(lesson.file) && lesson.status !== "planned";
  const chapterShortName = (chapter) => (typeof chapter.number === "number" ? `Ch ${chapter.number}` : chapter.title);

  function courseProgress(lessons) {
    const counted = lessons.filter((lesson) => !lesson.optional);
    const count = (status) => counted.filter((lesson) => lesson.status === status).length;
    return { total: counted.length, ready: count("new-template"), old: count("old-format"), planned: count("planned") };
  }

  /* The lesson this page is: <nav data-lesson="L03"> wins, otherwise match the file path. */
  function findCurrentLesson(lessons) {
    const declared = document.querySelector("[data-course-nav][data-lesson]");
    if (declared) return lessons.find((lesson) => lesson.id === declared.dataset.lesson) || null;
    return lessons.find((lesson) => lesson.file && new URL(lessonUrl(lesson)).pathname === location.pathname) || null;
  }

  function isIndexPage() {
    return location.pathname.replace(/\/$/, "/index.html") === new URL(courseIndexUrl()).pathname;
  }

  /* Nearest openable lessons before and after; `skipped` = planned lessons jumped over going forward. */
  function findNeighbours(lessons, current) {
    const at = current ? lessons.indexOf(current) : -1;
    const before = at < 0 ? [] : lessons.slice(0, at).reverse();
    const after = lessons.slice(at + 1);
    const next = after.find(isOpenable) || null;
    const skipped = next ? after.slice(0, after.indexOf(next)) : [];
    return { prev: before.find(isOpenable) || null, next, skipped };
  }

  function lessonName(lesson) { return `${lesson.id} · ${lesson.title}`; }

  function navArrow(lesson, direction) {
    const symbol = direction === "prev" ? "←" : "→";
    if (!lesson) return `<span class="nav-arrow is-disabled" aria-hidden="true">${symbol}</span>`;
    const label = `${direction === "prev" ? "Previous" : "Next"} lesson: ${lessonName(lesson)}`;
    return `<a class="nav-arrow" rel="${direction}" href="${lessonUrl(lesson)}" aria-label="${escapeHtml(label)}"
      title="${escapeHtml(label)}">${symbol}</a>`;
  }

  function courseMapRow(lesson, current) {
    const status = statusOf(lesson);
    const minutes = lesson.minutes ? `<span class="cm-min">${lesson.minutes}m</span>` : "";
    const inner = `<span class="cm-id">${lesson.id}</span><span class="cm-title">${escapeHtml(lesson.title)}</span>
      ${minutes}<span class="cm-badge">${status.badge}</span>`;
    const isCurrent = lesson === current;
    const classes = `cm-lesson ${status.css}${isCurrent ? " is-current" : ""}`;
    if (!isOpenable(lesson)) {
      return `<li class="${classes}"><span class="cm-row" aria-disabled="true"
        title="${escapeHtml(lessonName(lesson))}: ${status.label}">${inner}</span></li>`;
    }
    return `<li class="${classes}"><a class="cm-row" href="${lessonUrl(lesson)}"${isCurrent ? ' aria-current="page"' : ""}
      title="${escapeHtml(lessonName(lesson))}: ${status.label}">${inner}</a></li>`;
  }

  function buildCourseMap(lessons, current) {
    const course = courseData();
    const progress = courseProgress(lessons);
    const parts = course.parts || [];
    const partHtml = parts.map((part) => {
      const chapters = course.chapters.filter((chapter) => chapter.part === part.id);
      return `<section class="cm-part"><h3>${escapeHtml(part.title)}</h3>${chapters.map((chapter) => `
        <div class="cm-chapter"><h4>${escapeHtml(chapterShortName(chapter))}${typeof chapter.number === "number" ? ` · ${escapeHtml(chapter.title)}` : ""}</h4>
          <ol class="cm-lessons">${lessons.filter((lesson) => lesson.chapter === chapter).map((lesson) => courseMapRow(lesson, current)).join("")}</ol>
        </div>`).join("")}</section>`;
    }).join("");
    const dialog = element("dialog", "course-map");
    dialog.id = "course-map";
    dialog.setAttribute("aria-labelledby", "course-map-title");
    dialog.innerHTML = `<div class="cm-inner">
      <div class="cm-head"><h2 id="course-map-title">☰ Course map</h2>
        <button type="button" class="cm-close" aria-label="Close the course map">✕</button></div>
      <p class="cm-progress"><b>${progress.ready} of ${progress.total}</b> lessons in the new format ·
        ${progress.old} in an older format · ${progress.planned} planned</p>
      <p class="cm-legend"><span class="cm-badge is-ready">✓ ready</span> <span class="cm-badge is-old">older format</span>
        <span class="cm-badge is-planned">planned</span> <span class="muted">· Esc closes</span></p>
      <a class="cm-home" href="${courseIndexUrl()}">🏠 Course home: every chapter and the problem it answers</a>
      ${partHtml}</div>`;
    return dialog;
  }

  function wireCourseMap(button, dialog) {
    const inner = dialog.querySelector(".cm-inner");
    const open = () => {
      if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
      button.setAttribute("aria-expanded", "true");
      const target = dialog.querySelector(".is-current .cm-row") || dialog.querySelector(".cm-close");
      target.focus({ preventScroll: true });
      const row = dialog.querySelector(".is-current");
      if (row) inner.scrollTop = row.offsetTop - inner.clientHeight / 3;   // .cm-inner is position: relative
    };
    const close = () => { if (typeof dialog.close === "function") dialog.close(); else { dialog.removeAttribute("open"); onClosed(); } };
    const onClosed = () => { button.setAttribute("aria-expanded", "false"); button.focus(); };
    button.addEventListener("click", open);
    dialog.querySelector(".cm-close").addEventListener("click", close);
    dialog.addEventListener("close", onClosed);                                  // Esc and close() both end here
    dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });   // click on the backdrop
    dialog.addEventListener("keydown", (event) => { if (event.key === "Escape" && !dialog.close) close(); });
  }

  function renderCourseNav() {
    const lessons = courseLessons();
    const current = findCurrentLesson(lessons);
    document.querySelectorAll("[data-course-nav]").forEach((nav) => {
      if (nav.dataset.rendered) return;
      nav.dataset.rendered = "true";
      nav.classList.add("topbar");
      if (!nav.hasAttribute("aria-label")) nav.setAttribute("aria-label", "Course");
      const brand = `<a class="brand" href="${courseIndexUrl()}" aria-label="Packet Lab: course home"><span aria-hidden="true">📦</span><span
        class="brand-text"> Packet Lab</span></a>`;
      if (!lessons.length) {   // course.js missing or broken: still give a way home
        nav.innerHTML = `${brand}<a class="nav-fallback" href="${courseIndexUrl()}">Course index</a>`;
        return;
      }
      const { prev, next } = findNeighbours(lessons, current);
      const where = current
        ? `<span class="nav-ch">${escapeHtml(chapterShortName(current.chapter))} · </span><b>${current.id}</b> ${escapeHtml(current.title)}`
        : (isIndexPage() ? "Course home" : "");
      nav.innerHTML = `${brand}
        <span class="nav-where"${current ? ` title="${escapeHtml(`${chapterShortName(current.chapter)} · ${lessonName(current)}`)}"` : ""}>${where}</span>
        <span class="nav-steps">${navArrow(prev, "prev")}${navArrow(next, "next")}</span>
        <button type="button" class="nav-map-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="course-map"
          aria-label="Open the course map"><span aria-hidden="true">☰</span><span class="nav-map-label"> Course map</span></button>`;
      let dialog = document.getElementById("course-map");
      if (!dialog) { dialog = buildCourseMap(lessons, current); document.body.append(dialog); }
      wireCourseMap(nav.querySelector(".nav-map-btn"), dialog);
    });
  }

  function pagerLink(lesson, direction) {
    const word = direction === "prev" ? "<small>← previous</small>" : "<small>next →</small>";
    const extra = direction === "next" ? ' class="next"' : "";
    if (!lesson) return `<a${extra} href="${courseIndexUrl()}">${word}Course home</a>`;
    return `<a${extra} href="${lessonUrl(lesson)}">${word}${escapeHtml(lessonName(lesson))}</a>`;
  }

  /* "L05–L23" for a run of skipped lessons, "L42" for one. */
  function describeSkipped(skipped) {
    if (!skipped.length) return "";
    return skipped.length === 1 ? skipped[0].id : `${skipped[0].id}–${skipped[skipped.length - 1].id}`;
  }

  function renderCoursePagers() {
    const lessons = courseLessons();
    const current = findCurrentLesson(lessons);
    if (!current) return;
    const { prev, next, skipped } = findNeighbours(lessons, current);
    document.querySelectorAll("[data-course-pager]").forEach((pager) => {
      if (pager.dataset.rendered) return;
      pager.dataset.rendered = "true";
      pager.innerHTML = pagerLink(prev, "prev") + pagerLink(next, "next");
      if (!skipped.length) return;
      const note = element("p", "pager-gap muted",
        `${describeSkipped(skipped)} ${skipped.length === 1 ? "isn't" : "aren't"} written yet, so “next” jumps to the next ready lesson.
         The <a href="${courseIndexUrl()}">course home</a> shows where ${skipped.length === 1 ? "it fits" : "they fit"}.`);
      pager.after(note);
    });
  }

  /* Old-format lessons get a small, friendly note under their lesson tag. */
  function renderOldFormatNote() {
    const current = findCurrentLesson(courseLessons());
    const tag = document.querySelector("main .lesson-tag");
    if (!current || current.status !== "old-format" || !tag || document.querySelector(".old-format-note")) return;
    tag.after(element("p", "old-format-note",
      "📦 <b>Older format:</b> this lesson works fine, and it will be upgraded to the new 4-step shape " +
      "(see it → why it exists → check yourself → do it for real)."));
  }

  /* index.html: parts → chapters (title + the real problem it answers) → lesson cards. */
  function renderCourseIndex(container) {
    const course = courseData();
    if (!container || !course) return;
    const lessons = courseLessons();
    const progress = courseProgress(lessons);
    const percent = (part) => `${((100 * part) / progress.total).toFixed(1)}%`;
    const card = (lesson) => {
      const status = statusOf(lesson);
      const meta = [lesson.minutes ? `⏱ ${lesson.minutes} min` : "", lesson.needs && lesson.needs.length ? `needs ${lesson.needs.join(", ")}` : ""]
        .filter(Boolean).join(" · ");
      const body = `<div class="ci-top"><span class="num">${lesson.id}</span><span class="cm-badge ${status.css}">${status.badge}</span></div>
        <h4>${escapeHtml(lesson.title)}</h4>${lesson.summary ? `<p class="muted">${escapeHtml(lesson.summary)}</p>` : ""}
        ${meta ? `<p class="ci-meta">${meta}</p>` : ""}`;
      return isOpenable(lesson)
        ? `<a class="card lesson-card ci-card ${status.css}" href="${lessonUrl(lesson)}">${body}</a>`
        : `<div class="card ci-card ${status.css}" aria-disabled="true">${body}</div>`;
    };
    container.innerHTML = `
      <div class="course-progress" role="img" aria-label="${progress.ready} of ${progress.total} lessons in the new format, ${progress.old} in an older format, ${progress.planned} planned">
        <div class="cp-bar"><span class="is-ready" style="width:${percent(progress.ready)}"></span><span class="is-old" style="width:${percent(progress.old)}"></span></div>
        <p><b>${progress.ready} of ${progress.total} lessons</b> in the new format · ${progress.old} more work in an older format ·
          ${progress.planned} planned. New lessons appear here as they're written.</p>
      </div>
      ${(course.parts || []).map((part) => `
      <section class="ci-part" id="part-${part.id}">
        <h2>${escapeHtml(part.title)}</h2><p class="muted">${escapeHtml(part.blurb || "")}</p>
        ${course.chapters.filter((chapter) => chapter.part === part.id).map((chapter) => `
        <section class="ci-chapter" id="${chapter.id}">
          <h3><span class="ci-chnum">${escapeHtml(chapterShortName(chapter))}</span>${typeof chapter.number === "number" ? ` ${escapeHtml(chapter.title)}` : ""}</h3>
          <p class="ci-problem"><span aria-hidden="true">❓</span> ${escapeHtml(chapter.problem || "")}</p>
          <div class="ci-lessons">${lessons.filter((lesson) => lesson.chapter === chapter).map(card).join("")}</div>
        </section>`).join("")}
      </section>`).join("")}`;
  }

  function renderCourse() {
    renderCourseNav();
    renderCoursePagers();
    renderOldFormatNote();
    document.querySelectorAll("[data-course-index]").forEach((container) => {
      if (!container.dataset.rendered) { container.dataset.rendered = "true"; renderCourseIndex(container); }
    });
  }

  /* Kept for the pages that call it. The course nav is drawn by renderCourse() (it runs by itself
   * when lab.js loads; calling it again does nothing). Any hand-written `.topbar-links` strip still
   * gets its current link highlighted: full resolved paths are compared (not "endsWith"), so
   * "index.html" can't match a lesson and a URL ending in "/" matches nothing. */
  function markCurrentNav() {
    renderCourse();
    const here = location.pathname.replace(/\/$/, "/index.html");
    document.querySelectorAll(".topbar-links a").forEach((link) => {
      if (new URL(link.href, location.href).pathname !== here) return;
      link.classList.add("current");
      link.setAttribute("aria-current", "page");
      const strip = link.closest(".topbar-links");
      if (strip.scrollWidth > strip.clientWidth) {
        strip.scrollLeft = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;  // strip is position: relative
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderCourse);
  else renderCourse();

  /* ── Offline support (published website only) ──
   * The public site ships a service worker (sw.js, built by tools/publish-site.sh) at the site root, which
   * is COURSE_ROOT: one level above this script. Over file:// there is no service worker, and in the
   * source folder there is no sw.js, so registration is skipped or fails quietly: nothing changes there.
   * A small fixed note (no layout shift) says "Available offline ✓" once, after the first full download,
   * and "Update ready — reload" when a newer version of the site has been downloaded. */
  function registerOfflineSupport() {
    if (!/^https?:$/.test(location.protocol) || !("serviceWorker" in navigator)) return;
    const workerUrl = new URL("sw.js", COURSE_ROOT);
    navigator.serviceWorker.register(workerUrl.href, { scope: COURSE_ROOT.pathname })
      .then(watchForWorkerChanges)
      .catch(() => {});   // no sw.js here (e.g. the source folder served locally): stay online-only
  }

  function watchForWorkerChanges(registration) {
    const firstInstall = !navigator.serviceWorker.controller;
    if (registration.waiting && !firstInstall) offerUpdate(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
        if (worker.state === "activated" && firstInstall) showOfflineNote("Available offline ✓");
      });
    });
  }

  function offerUpdate(worker) {
    const note = showOfflineNote("Update ready — ", true);
    const button = element("button", "pwa-note-action", "reload");
    button.type = "button";
    button.addEventListener("click", () => {
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
      worker.postMessage("SKIP_WAITING");
    });
    note.append(button);
  }

  function showOfflineNote(text, sticky = false) {
    document.querySelectorAll(".pwa-note").forEach((old) => old.remove());
    const note = element("div", "pwa-note");
    note.setAttribute("role", "status");
    note.textContent = text;
    document.body.append(note);
    if (!sticky) setTimeout(() => note.remove(), 4000);
    return note;
  }

  if (document.readyState === "complete") registerOfflineSupport();
  else window.addEventListener("load", registerOfflineSupport);

  const course = { data: courseData, lessons: courseLessons, lessonUrl, progress: () => courseProgress(courseLessons()), renderIndex: renderCourseIndex };

  return { createLane, createStepper, createScene, createHexView, createQuiz, hexToBytes, sleep, pause, settings, markCurrentNav, course };
})();
