(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- hero: the scheduler loop on HolonomicDrive ---------- */
  (function () {
    var lines = $$('#heroCode span');
    var note = $('#heroNote');
    var tick = 0;
    function show(kind, text) {
      lines.forEach(function (l) { l.classList.toggle('on', l.dataset.hl === kind); });
      note.textContent = text;
    }
    function step() {
      tick++;
      if (tick === 1) show('initialize', 'Tick 1. initialize() runs once.');
      else show('execute', 'Tick ' + tick + '. execute() runs again and sends fresh speeds to the drive.');
    }
    if (reduce) { show('execute', 'After the first tick, execute() runs every tick.'); return; }
    step();
    setInterval(function () { if (!document.hidden) step(); }, 900);
  })();

  /* ---------- lifecycle lab ---------- */
  (function () {
    var kindSel = $('#lcKind'), rows = $('#lcRows'), empty = $('#lcEmpty'), table = $('#lcTable');
    var btnStep = $('#lcStep'), btnCancel = $('#lcCancel'), btnReset = $('#lcReset');
    var tick, running, pos;
    function reset() {
      tick = 0; running = false; pos = 0;
      rows.innerHTML = '';
      table.hidden = true; empty.hidden = false;
      btnStep.disabled = false; btnCancel.disabled = true;
    }
    function call(name, cls) { return '<code' + (cls ? ' class="' + cls + '"' : '') + '>' + name + '</code>'; }
    function addRow(calls, state) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + tick + '</td><td>' + calls.join(' ') + '</td><td>' + state + '</td>';
      rows.appendChild(tr);
    }
    function finish(interrupted) {
      running = false; btnStep.disabled = true; btnCancel.disabled = true;
    }
    function step() {
      var kind = kindSel.value;
      table.hidden = false; empty.hidden = true;
      tick++;
      var calls = [], state = '', done = false;
      if (!running) { calls.push(call('initialize()')); running = true; btnCancel.disabled = false; }
      calls.push(call('execute()'));
      if (kind === 'arm') {
        pos = Math.min(36, pos + 12);
        var fin = Math.abs(pos - 36) <= 2;
        calls.push(call('isFinished() = ' + fin));
        state = 'Arm at ' + pos + '°, goal 36°.';
        if (fin) { calls.push(call('end(false)', 'is-end')); state += ' Within 2°, so the command ends itself.'; done = true; }
      } else if (kind === 'drive') {
        calls.push(call('isFinished() = false'));
        state = 'Sends speeds to the drive, and keeps doing it.';
      } else if (kind === 'instant') {
        calls.push(call('isFinished() = true'));
        calls.push(call('end(false)', 'is-end'));
        state = 'The lambda ran in initialize(). execute() had nothing to do.';
        done = true;
      } else {
        calls.push(call('isFinished() = false'));
        state = 'Flywheel is spinning. Only a cancel or a timeout will stop it.';
      }
      addRow(calls, state);
      if (done) finish(false);
    }
    function cancel() {
      tick++;
      addRow([call('end(true)', 'is-end')], 'Cancelled. interrupted is true, so this is where you stop the hardware.');
      finish(true);
    }
    btnStep.addEventListener('click', step);
    btnCancel.addEventListener('click', cancel);
    btnReset.addEventListener('click', reset);
    kindSel.addEventListener('change', reset);
    reset();

    $$('input[name=g1]').forEach(function (r) {
      r.addEventListener('change', function () {
        var out = $('#g1out');
        out.textContent = r.value === '1'
          ? 'Yes. It runs once but it is empty. InstantCommand never overrides it, and all the work happens in initialize().'
          : r.value === '0'
            ? 'Almost. It does get called once, in the same tick as initialize(), but it has nothing in it. Run the InstantCommand above and look.'
            : 'No. isFinished() is true right away, so it is over after the first tick.';
      });
    });
  })();

  /* ---------- pick the form ---------- */
  (function () {
    var items = [
      { q: 'Stop the flywheel from several places in the code.', a: 'factory',
        why: 'Small enough to live in the subsystem under a good name. Flywheel.stopCommand() already does.' },
      { q: 'Spin a motor while a button is held, then stop it no matter how the command ends.', a: 'inline',
        why: 'Commands.startEnd does this in three lines. No new file.' },
      { q: 'Drive toward a pose, resetting three controllers when it starts and reading a supplier every tick.', a: 'class',
        why: 'It has setup and state of its own. That is HolonomicDrive extends Command.' },
      { q: 'Raise the arm, wait until it is there, then run the flywheel for one second.', a: 'group',
        why: 'Three commands you already have, in order. Use Commands.sequence or andThen.' }
    ];
    var names = { factory: 'Factory on the subsystem', inline: 'Inline command', 'class': 'Command class', group: 'Group' };
    var host = $('#pickList');
    items.forEach(function (it, i) {
      var d = document.createElement('div'); d.className = 'pick';
      var fs = '<fieldset><legend>' + it.q + '</legend><div class="opts">';
      Object.keys(names).forEach(function (k) {
        fs += '<label><input type="radio" name="pick' + i + '" value="' + k + '">' + names[k] + '</label>';
      });
      fs += '</div><p class="why" role="status"></p></fieldset>';
      d.innerHTML = fs; host.appendChild(d);
      $$('input', d).forEach(function (inp) {
        inp.addEventListener('change', function () {
          $$('label', d).forEach(function (l) { l.classList.remove('right', 'wrong'); });
          var lab = inp.parentNode;
          var ok = inp.value === it.a;
          lab.classList.add(ok ? 'right' : 'wrong');
          $('.why', d).textContent = ok ? it.why : 'Not the best fit. Try another.';
        });
      });
    });
  })();

  /* ---------- subsystem board ---------- */
  (function () {
    var subs = ['Drive', 'Arm', 'Flywheel'];
    var cmds = [
      { id: 'joy', name: 'Joystick drive', sub: 'default for Drive', req: ['Drive'], def: 'Drive' },
      { id: 'lock', name: 'Lock heading', sub: 'needs Drive', req: ['Drive'] },
      { id: 'arm', name: 'Arm to 40°', sub: 'needs Arm', req: ['Arm'] },
      { id: 'fly', name: 'Spin up flywheel', sub: 'needs Flywheel', req: ['Flywheel'] },
      { id: 'shoot', name: 'Shoot sequence', sub: 'needs Arm + Flywheel', req: ['Arm', 'Flywheel'] },
      { id: 'print', name: 'Log telemetry', sub: 'needs nothing', req: [] }
    ];
    var byId = {}; cmds.forEach(function (c) { byId[c.id] = c; });
    var owner, running, logEl = $('#boardLog'), chipsEl = $('#chips');

    function render() {
      subs.forEach(function (s) {
        var o = owner[s], el = $('#own-' + s);
        var prevTxt = el.textContent;
        if (o) { el.className = 'owner'; el.innerHTML = byId[o].name + (byId[o].def === s ? '<small>default command</small>' : ''); }
        else { el.className = 'owner idle'; el.textContent = 'Nobody'; }
      });
      subs.forEach(function (s) { var el = $('#own-' + s); if (el.textContent !== el.dataset.last) { el.dataset.last = el.textContent; el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); } });
      $$('.chip', chipsEl).forEach(function (c) { c.classList.toggle('live', !!running[c.dataset.id]); });
    }
    function log(msg, cut) {
      var li = document.createElement('li'); li.textContent = msg; if (cut) li.className = 'cut';
      logEl.insertBefore(li, logEl.firstChild);
      while (logEl.children.length > 6) logEl.removeChild(logEl.lastChild);
    }
    function stop(id) {
      delete running[id];
      byId[id].req.forEach(function (s) { if (owner[s] === id) owner[s] = null; });
      // default commands come back when a subsystem is free
      cmds.forEach(function (c) {
        if (c.def && !owner[c.def] && !running[c.id]) { running[c.id] = true; owner[c.def] = c.id; }
      });
    }
    function schedule(id) {
      var c = byId[id];
      if (running[id]) { stop(id); log(c.name + ' cancelled by you.', true); render(); return; }
      var kicked = [];
      c.req.forEach(function (s) {
        var o = owner[s];
        if (o && o !== id && kicked.indexOf(o) < 0) kicked.push(o);
      });
      kicked.forEach(function (o) {
        delete running[o];
        byId[o].req.forEach(function (s) { if (owner[s] === o) owner[s] = null; });
      });
      running[id] = true;
      c.req.forEach(function (s) { owner[s] = id; });
      var msg = c.name + ' scheduled.';
      if (kicked.length) msg += ' Interrupted: ' + kicked.map(function (k) { return byId[k].name; }).join(', ') + '.';
      else if (!c.req.length) msg += ' It needs nothing, so it kicked nothing off.';
      log(msg, kicked.length > 0);
      cmds.forEach(function (d) {
        if (d.def && !owner[d.def] && !running[d.id]) { running[d.id] = true; owner[d.def] = d.id; log(d.name + ' is back because Drive was free.'); }
      });
      render();
      subs.forEach(function (s) {
        var slot = $('.slot[data-sub=' + s + ']');
        if (c.req.indexOf(s) >= 0) { slot.classList.add('flash'); setTimeout(function () { slot.classList.remove('flash'); }, 350); }
      });
    }
    function reset() {
      owner = { Drive: 'joy', Arm: null, Flywheel: null };
      running = { joy: true };
      logEl.innerHTML = '';
      log('Robot enabled. The default command has Drive.');
      render();
    }
    cmds.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.id = c.id;
      b.innerHTML = c.name + '<small>' + c.sub + '</small>';
      b.addEventListener('click', function () { schedule(c.id); });
      chipsEl.appendChild(b);
    });
    $('#boardReset').addEventListener('click', reset);
    reset();
  })();

  /* ---------- trigger timelines ---------- */
  (function () {
    var N = 14;
    var pressed = [false, false, true, true, true, true, true, false, false, true, false, false, true, true];
    // tick numbers are 1..14; pressed[i] is the button state during tick i+1
    var bind = $('#tbBind'), cmd = $('#tbCmd'), strip = $('#strip'), out = $('#tbOut');

    function simulate(b, c) {
      var run = [], on = false, left = 0;
      for (var i = 0; i < N; i++) {
        var prev = i > 0 ? pressed[i - 1] : false, now = pressed[i];
        var rise = now && !prev, fall = !now && prev;
        if (b === 'onTrue' && rise && !on) { on = true; left = 3; }
        if (b === 'whileTrue') { if (rise && !on) { on = true; left = 3; } if (fall) on = false; }
        if (b === 'toggleOnTrue' && rise) { if (on) on = false; else { on = true; left = 3; } }
        if (b === 'onFalse' && fall && !on) { on = true; left = 3; }
        run.push(on);
        if (on && c === 'three') { left--; if (left === 0) on = false; }
      }
      return run;
    }
    var text = {
      'onTrue|forever': 'The first press starts it and nothing ever stops it. Later presses do nothing since it is already running.',
      'onTrue|three': 'Each press starts it, and it ends itself three ticks later. Letting go changes nothing.',
      'whileTrue|forever': 'Runs only while the button is held and gets cancelled on release. Our drive-to-pose bindings work like this.',
      'whileTrue|three': 'It ends after three ticks even if you keep holding, and will not start again until the next press.',
      'toggleOnTrue|forever': 'One press starts it, the next press cancels it. Holding does nothing extra.',
      'toggleOnTrue|three': 'A press starts it. If it already ended by itself, the next press starts it again instead of cancelling.',
      'onFalse|forever': 'Nothing happens on press. It starts the moment you release, then keeps going.',
      'onFalse|three': 'Starts on every release and ends three ticks later.'
    };
    function row(label, vals, cls) {
      var h = '<div class="strip-row"><b>' + label + '</b>';
      vals.forEach(function (v) { h += '<i class="' + (v ? cls : '') + '"></i>'; });
      return h + '</div>';
    }
    var built = false;
    function draw() {
      var run = simulate(bind.value, cmd.value);
      if (!built) {
        var h = row('Button', pressed, 'on-b') + row('Command', run, 'on-c');
        h += '<div class="strip-row strip-ticks"><b>Tick</b>';
        for (var i = 1; i <= N; i++) h += '<span>' + i + '</span>';
        h += '</div>';
        strip.innerHTML = h;
        $$('.strip-row i', strip).forEach(function (c, k) { c.style.setProperty('--i', k % N); });
        built = true;
      } else {
        $$('.strip-row', strip)[1].querySelectorAll('i').forEach(function (c, k) { c.classList.toggle('on-c', run[k]); });
      }
      out.style.opacity = 0;
      setTimeout(function () { out.textContent = text[bind.value + '|' + cmd.value]; out.style.opacity = 1; }, 140);
    }
    bind.addEventListener('change', draw);
    cmd.addEventListener('change', draw);
    draw();
  })();

  /* ---------- order the routine ---------- */
  (function () {
    var all = {
      a: 'Set the arm goal to 40°',
      b: 'Wait until the arm is within 2° of 40°',
      c: 'Start the flywheel at 3000 RPM',
      d: 'Wait one second',
      e: 'Stop the flywheel',
      f: 'Send the arm back to 0°'
    };
    var order = ['d', 'f', 'a', 'e', 'c', 'b'];
    var list = $('#steps'), outEl = $('#stepsOut');
    var marks = {};
    function render() {
      list.innerHTML = '';
      order.forEach(function (k, i) {
        var li = document.createElement('li');
        if (marks[k]) li.className = marks[k];
        li.innerHTML = '<span>' + all[k] + '</span>';
        var up = document.createElement('button'), dn = document.createElement('button');
        up.type = dn.type = 'button';
        up.textContent = '↑'; dn.textContent = '↓';
        up.setAttribute('aria-label', 'Move up: ' + all[k]);
        dn.setAttribute('aria-label', 'Move down: ' + all[k]);
        up.disabled = i === 0; dn.disabled = i === order.length - 1;
        up.addEventListener('click', function () { move(i, -1, 'up'); });
        dn.addEventListener('click', function () { move(i, 1, 'dn'); });
        li.appendChild(up); li.appendChild(dn);
        list.appendChild(li);
      });
    }
    function move(i, d, which) {
      var t = order[i]; order[i] = order[i + d]; order[i + d] = t;
      marks = {}; outEl.textContent = '';
      render();
      var btns = $$('#steps li')[i + d].querySelectorAll('button');
      var tgt = btns[which === 'up' ? 0 : 1];
      if (tgt && !tgt.disabled) tgt.focus(); else if (btns[which === 'up' ? 1 : 0]) btns[which === 'up' ? 1 : 0].focus();
    }
    var rules = [
      ['a', 'b', 'The arm needs its goal before you can wait for it to get there.'],
      ['b', 'd', 'Do not start the one second until the arm is in place.'],
      ['c', 'd', 'Start the flywheel before you wait on it.'],
      ['d', 'e', 'Stop the flywheel once the second is up, not before.'],
      ['b', 'f', 'Only lower the arm after it reached the top and the shot is done.'],
      ['e', 'f', 'Stop the flywheel before lowering the arm.']
    ];
    $('#stepsCheck').addEventListener('click', function () {
      marks = {}; var msgs = [];
      rules.forEach(function (r) {
        if (order.indexOf(r[0]) > order.indexOf(r[1])) { msgs.push(r[2]); marks[r[0]] = marks[r[1]] = 'no'; }
      });
      order.forEach(function (k) { if (!marks[k]) marks[k] = 'ok'; });
      outEl.textContent = msgs.length
        ? msgs[0] + (msgs.length > 1 ? ' (' + (msgs.length - 1) + ' more to fix.)' : '')
        : 'This order works. Starting the flywheel before or after the arm moves are both fine, so yours may differ from a classmate’s.';
      render();
    });
    render();
  })();

  /* ---------- find the bug ---------- */
  (function () {
    var bugs = [
      {
        title: 'RobotContainer.java, the registered auto command',
        code: 'NamedCommands.registerCommand(\n    "Run Flywheel",\n    Commands.startEnd(\n        () -> flywheel.runVelocity(RotationsPerSecond.of(500/60)),\n        flywheel::stop,\n        flywheel)\n    .withTimeout(5.0));',
        q: 'The author wants 500 RPM. What does the flywheel actually get?',
        opts: ['500 RPM, which is correct',
               'About 480 RPM, because 500/60 is integer division and gives 8',
               'It never stops, because startEnd needs an isFinished',
               'Nothing, because RotationsPerSecond cannot take an int'],
        a: 1,
        why: 'Both operands are ints, so Java drops the remainder: 500/60 is 8, and 8 rotations per second is 480 RPM. Writing 500.0/60.0 fixes it. The TODO beside this line in the repo points at the same unit trouble.'
      },
      {
        title: 'SetArmAngleTemplate used with a 70° goal',
        code: 'public class SetArmAngleTemplate extends Command {\n    initialize():  arm.setArmGoal(setpointDegs);   // 70\n    isFinished():  return Math.abs(arm.getArmPositionDegs() - setpointDegs) <= thresholdDegs;\n}\n\n// Arm.java\nsetArmGoal(g): g = MathUtil.clamp(g, LOWER_BOUND_DEGS, UPPER_BOUND_DEGS);  // 0 to 45',
        q: 'You schedule it with a goal of 70° and a threshold of 2°. What happens?',
        opts: ['The arm goes to 70° and the command ends',
               'The arm stops at 45° and the command never ends',
               'The arm goes to 45° and the command ends right away',
               'The command throws when it is scheduled'],
        a: 1,
        why: 'The subsystem clamps the goal to 45°, but the command still compares the arm to 70°. The gap never closes, so isFinished() never returns true and the arm stays owned by this command. Compare against the clamped value, or ask the arm whether it is at its goal.'
      },
      {
        title: 'LinearSlide.setSlideTarget',
        code: 'public Command setSlideTarget(double goalInches, double thresholdInches) {\n    return new InstantCommand(() -> setExtenderGoal(goalInches), this)\n            .until(() -> slideAtSetpoint(thresholdInches));\n}',
        q: 'The author wants the command to last until the slide arrives. What does it do?',
        opts: ['Waits until the slide is at its setpoint, then ends',
               'Sets the goal and ends in the same tick, because InstantCommand is already finished',
               'Never ends, because until() has no effect',
               'Sets the goal every tick until the slide arrives'],
        a: 1,
        why: '.until() races the command against the condition and ends when the first one finishes. An InstantCommand finishes immediately, so the race is over before it starts. Anything waiting on this command, such as a sequence, will carry on while the slide is still moving. Use runOnce(...).andThen(waitUntil(...)) instead.'
      },
      {
        title: 'RobotContainer.java, the test() bindings',
        code: 'driver.a().whileTrue(new InstantCommand(() -> slide.setExtenderGoal(10)));\ndriver.b().whileTrue(new InstantCommand(() -> slide.setExtenderGoal(0)));',
        q: 'Which problem do these two lines have that matters most once more commands use the slide?',
        opts: ['whileTrue is not allowed on an InstantCommand',
               'They never declare the slide as a requirement, so the scheduler cannot protect it',
               'The slide will move to 10 inches and never come back',
               'driver.a() and driver.b() cannot both be bound'],
        a: 1,
        why: 'No requirement is passed, so these commands do not own the slide. Another command could drive the slide at the same time and nothing would be interrupted. Pass the subsystem as the second argument, or use a factory such as slide.setSlideTarget(...) once that one is fixed.'
      }
    ];
    var host = $('#bugs');
    bugs.forEach(function (b, i) {
      var el = document.createElement('div'); el.className = 'bug reveal';
      var opts = b.opts.map(function (o, j) {
        return '<label><input type="radio" name="bug' + i + '" value="' + j + '"><span>' + o + '</span></label>';
      }).join('');
      el.innerHTML = '<div class="bug-code"><h3>' + b.title + '</h3><pre><code></code></pre></div>' +
        '<div class="bug-q"><fieldset><legend>' + b.q + '</legend>' + opts + '</fieldset><p class="bug-why" role="status"></p></div>';
      $('code', el).textContent = b.code;
      host.appendChild(el);
      $$('input', el).forEach(function (inp) {
        inp.addEventListener('change', function () {
          $$('label', el).forEach(function (l) { l.classList.remove('right', 'wrong'); });
          var ok = +inp.value === b.a;
          inp.parentNode.classList.add(ok ? 'right' : 'wrong');
          if (!ok) $$('label', el)[b.a].classList.remove('right');
          $('.bug-why', el).innerHTML = ok ? '<strong>That is it.</strong>' : '<strong>Not quite. Read the code again, then try another.</strong>';
          if (ok) $('.bug-why', el).innerHTML += b.why.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        });
      });
    });
  })();

  /* ---------- write-it tasks ---------- */
  (function () {
    var tasks = [
      {
        title: 'A flywheel factory',
        brief: 'Inside Flywheel, write spinUpCommand(double rpm). It should spin the flywheel while scheduled and stop it however it ends. Mind your units: runVelocity takes an AngularVelocity.',
        start: 'public Command spinUpCommand(double rpm) {\n    // your code\n}',
        answer: 'public Command spinUpCommand(double rpm) {\n    return Commands.startEnd(\n            () -> runVelocity(RotationsPerSecond.of(rpm / 60.0)),\n            this::stop,\n            this);\n}',
        check: ['Did you divide by 60.0, not 60?', 'Does it stop on cancel as well as on timeout?', 'Is the Flywheel passed as the requirement?']
      },
      {
        title: 'An arm command that really finishes',
        brief: 'Inside Arm, write goToAngle(double goalDegs, double thresholdDegs). It must keep the arm required until the arm has arrived, and it must finish even if the caller asks for an angle beyond the limits.',
        start: 'public Command goToAngle(double goalDegs, double thresholdDegs) {\n    // your code\n}',
        answer: 'public Command goToAngle(double goalDegs, double thresholdDegs) {\n    double goal = MathUtil.clamp(\n            goalDegs, ArmConstants.LOWER_BOUND_DEGS, ArmConstants.UPPER_BOUND_DEGS);\n    return Commands.runOnce(() -> setArmGoal(goal), this)\n            .andThen(Commands.waitUntil(() -> atPositionDegs(goal, thresholdDegs)));\n}',
        check: ['Did you compare against the clamped goal? (Bug two.)', 'Is the arm still owned while you wait? The sequence takes the requirements of runOnce.', 'Could you have used until() here? Why not?']
      },
      {
        title: 'A shoot routine on a trigger',
        brief: 'In RobotContainer, using the two factories above, raise the arm to 40°, run the flywheel at 3000 RPM for one second, then bring the arm home. Bind it to the right trigger. Then decide what should happen if the driver lets go halfway.',
        start: 'Command shoot = /* your code */;\ndriver.rightTrigger()./* which binding? */(shoot);',
        answer: 'Command shoot = Commands.sequence(\n        arm.goToAngle(40, 2),\n        flywheel.spinUpCommand(3000).withTimeout(1.0),\n        arm.goToAngle(0, 2));\n\ndriver.rightTrigger().onTrue(shoot);\n\n// With whileTrue(shoot), letting go cancels the sequence\n// and the arm is left wherever it was. With onTrue, the\n// sequence always finishes and returns the arm home.',
        check: ['Which binding makes the arm come home if the driver releases early, and what does it cost you?', 'What does withTimeout(1.0) do to the startEnd command: finish it or cancel it? Does the flywheel still stop?', 'Which subsystems does the whole sequence require, and what does it interrupt?']
      }
    ];
    var host = $('#tasks');
    tasks.forEach(function (t, i) {
      var el = document.createElement('div'); el.className = 'task reveal';
      el.innerHTML = '<h3></h3><p></p><textarea spellcheck="false" aria-label="Your code for ' + t.title + '"></textarea>' +
        '<details><summary>Show a model answer</summary><pre><code></code></pre></details><ul class="check"></ul>';
      $('h3', el).textContent = t.title;
      $('p', el).textContent = t.brief;
      $('textarea', el).value = t.start;
      $('code', el).textContent = t.answer;
      t.check.forEach(function (c) { var li = document.createElement('li'); li.textContent = c; $('.check', el).appendChild(li); });
      host.appendChild(el);
    });
  })();

  /* ---------- button ripple ---------- */
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.btn');
    if (!b || reduce) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    var s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    b.appendChild(s);
    setTimeout(function () { s.remove(); }, 750);
  });

  /* ---------- current section in the bar ---------- */
  (function () {
    var links = $$('.bar nav a');
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var ids = { lifecycle: 'lifecycle', 'lifecycle-lab': 'lifecycle', forms: 'lifecycle', requirements: 'requirements', 'requirements-lab': 'requirements', triggers: 'triggers', groups: 'groups', practice: 'practice', build: 'practice', next: 'practice' };
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && ids[e.target.id]) {
          links.forEach(function (a) { a.classList.remove('here'); });
          map[ids[e.target.id]].classList.add('here');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(ids).forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });
  })();

  /* ---------- entrances ---------- */
  (function () {
    document.documentElement.classList.remove('no-js');
    if (reduce || !('IntersectionObserver' in window)) { $$('.reveal').forEach(function (e) { e.classList.add('in'); }); return; }
    var targets = $$('.sec-head h2, .sec-head p, .lab-head h2, .lab-head p, .lead, .aside, .flow li, .note, .bind, .read > *, .form-item, .def, .forms-pick, .trig-lab, .gtable, .builder, .files li');
    targets.forEach(function (t, i) { t.classList.add('reveal'); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(function (t, i) { t.style.setProperty('--d', (i % 4) * 70 + 'ms'); io.observe(t); });
  })();
})();
