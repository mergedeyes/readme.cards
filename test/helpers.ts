import assert from 'node:assert/strict';

/**
 * A small well-formedness check for the SVGs we write: tags must nest, and every
 * & must start an entity. Node has no XML parser built in, and this catches the
 * mistakes string-built SVG tends to have.
 */
export function assertWellFormedSvg(svg: string) {
  assert.ok(svg.startsWith('<svg '), 'starts with <svg');
  assert.doesNotMatch(svg, /&(?!(amp|lt|gt|quot|#39);)/, 'every & is an entity');
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(svg))) {
    const between = svg.slice(last, m.index);
    assert.ok(!between.includes('<') && !between.includes('>'), `stray angle bracket near: ${between.slice(0, 80)}`);
    last = tag.lastIndex;
    const [, closing, name, , selfClosing] = m;
    if (closing) assert.equal(stack.pop(), name, `closing </${name}>`);
    else if (!selfClosing) stack.push(name!);
  }
  assert.equal(svg.slice(last), '', 'nothing after the last tag');
  assert.deepEqual(stack, [], 'all tags closed');
}
