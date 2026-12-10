import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

// CodeMirror colours matching the cyanotype palette in index.css.
const chrome = EditorView.theme(
  {
    '&': { color: '#eaf2ff', backgroundColor: 'transparent', height: '100%', fontSize: '13px' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: '"Fragment Mono", ui-monospace, monospace', lineHeight: '1.65' },
    '.cm-content': { caretColor: '#ff6b1a', padding: '10px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#ff6b1a', borderLeftWidth: '2px' },
    '.cm-gutters': { backgroundColor: 'transparent', color: 'rgb(102 131 165 / 0.75)', border: 'none' },
    '.cm-activeLine': { backgroundColor: 'rgb(162 205 255 / 0.045)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#ffb27a' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
      { backgroundColor: 'rgb(255 107 26 / 0.22)' },
    '.cm-matchingBracket': { backgroundColor: 'rgb(162 205 255 / 0.16)', outline: 'none' },
    '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: 'none', color: '#a7bfdb' },
    '.cm-tooltip': { backgroundColor: '#092847', border: '1px solid rgb(162 205 255 / 0.25)', color: '#eaf2ff' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'rgb(255 107 26 / 0.3)', color: '#fff' },
  },
  { dark: true },
);

const syntax = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: '#ffb27a' },
  { tag: [t.typeName, t.standard(t.name)], color: '#7fd6e8' },
  { tag: [t.string, t.special(t.string)], color: '#9fe6c3' },
  { tag: [t.number, t.bool, t.null], color: '#ffd479' },
  { tag: t.comment, color: '#6683a5', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation, t.bracket], color: '#a7bfdb' },
  { tag: t.special(t.name), color: '#ff9ab0' },
]);

export const cyanotype = [chrome, syntaxHighlighting(syntax)];
