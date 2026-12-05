import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../src/tools/stopAnimations.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});

function setup(initialSystemPreference = false) {
  const attributes = new Set();
  const legacyChanges = [];
  const classes = new Set();
  const set = (values) => (name, enabled) => enabled ? values.add(name) : values.delete(name);
  const document = new EventTarget();
  document.documentElement = {
    classList: { toggle: set(classes) },
    toggleAttribute: set(attributes),
  };

  const media = new EventTarget();
  media.matches = initialSystemPreference;
  let subscriptions = 0;
  let queries = 0;
  const subscribe = media.addEventListener.bind(media);
  media.addEventListener = (name, listener) => {
    subscriptions += 1;
    subscribe(name, listener);
  };
  const window = {
    matchMedia(query) {
      assert.equal(query, '(prefers-reduced-motion: reduce)');
      queries += 1;
      return media;
    },
  };
  const originalMatchMedia = window.matchMedia;

  const events = [];
  document.addEventListener('asw:reduced-motion-change', ({ detail }) => {
    events.push({
      ...detail,
      attribute: attributes.has('data-asw-reduced-motion'),
      legacyClass: classes.has('asw-stop-animations'),
      legacyStyles: legacyChanges.at(-1)?.enable === true,
    });
  });
  const exports = {};
  function require(name) {
    if (name === '../enum/Selectors') return { withinContentRoots: (selectors) => selectors };
    assert.equal(name, '../utils/cssGenerator');
    return {
      injectToolCSS(config) {
        legacyChanges.push(config);
        document.documentElement.classList.toggle(`asw-${config.id}`, config.enable);
      },
    };
  }
  runInNewContext(outputText, { document, window, CustomEvent, exports, require });
  return {
    apply: exports.default,
    setSystemPreference(matches) {
      media.matches = matches;
      media.dispatchEvent(new Event('change'));
    },
    events,
    legacyChanges,
    get subscriptions() { return subscriptions; },
    get queries() { return queries; },
    preservesNativeMatchMedia: () => window.matchMedia === originalMatchMedia,
  };
}

function snapshot(widgetEnabled, systemReducedMotion) {
  const reducedMotion = widgetEnabled || systemReducedMotion;
  return { reducedMotion, widgetEnabled, systemReducedMotion, attribute: reducedMotion, legacyClass: widgetEnabled, legacyStyles: widgetEnabled };
}

test('initializes with either preference, and removes the attribute when both are off', () => {
  for (const widgetEnabled of [false, true]) {
    for (const systemReducedMotion of [false, true]) {
      const fixture = setup(systemReducedMotion);
      fixture.apply(widgetEnabled);
      assert.deepEqual(fixture.events, [snapshot(widgetEnabled, systemReducedMotion)]);
    }
  }
});

test('combines toggles and live OS changes without duplicate listeners or events', () => {
  const fixture = setup();
  fixture.apply();
  fixture.apply(true);
  fixture.apply(true); // Rendering tools again leaves the preference unchanged.
  fixture.setSystemPreference(true);
  fixture.apply(false); // The OS still asks for reduced motion.
  fixture.setSystemPreference(false);
  fixture.setSystemPreference(false);
  assert.deepEqual(fixture.events, [
    snapshot(false, false),
    snapshot(true, false),
    snapshot(true, true),
    snapshot(false, true),
    snapshot(false, false),
  ]);
  assert.deepEqual(fixture.legacyChanges.map(({ enable }) => enable), [false, true, false]);
  assert.deepEqual({ ...fixture.legacyChanges[1].styles }, {
    transition: 'none',
    'animation-fill-mode': 'forwards',
    'animation-iteration-count': '1',
    'animation-duration': '.01s',
  });
  assert.equal(fixture.subscriptions, 1);
  assert.equal(fixture.queries, 1);
  assert.ok(fixture.preservesNativeMatchMedia());
});

test('limits the bundled CSS override to the widget controls', async () => {
  const css = await readFile(new URL('../dist/styles.css', import.meta.url), 'utf8');
  assert.match(css, /:root\[data-asw-reduced-motion\] :is\(\.asw-menu,\.asw-menu-header div\[role=button\],\.asw-btn,\.asw-plus,\.asw-minus\)\{transition:\s*none\s*!important\}/);
});
