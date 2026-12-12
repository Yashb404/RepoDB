import { PostgreSQL, sql } from '@codemirror/lang-sql';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';
import { editorTheme } from '../editorTheme';

type Props = {
  value: string;
  label: string; // accessible name for the editing area
  readOnly?: boolean;
  onChange: (value: string) => void;
  onRun: () => void;
  onFormat?: () => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
};

// A CodeMirror 6 editor mounted into a div. CodeMirror owns its DOM; React only
// pushes in new text when it changes from outside (e.g. loading a preset).
export function SqlEditor({ value, label, readOnly = false, onChange, onRun, onFormat, onCursorChange }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Latest callbacks, read by the editor's listeners without re-creating the editor.
  const callbacks = useRef({ onChange, onRun, onFormat, onCursorChange });
  useEffect(() => {
    callbacks.current = { onChange, onRun, onFormat, onCursorChange };
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          sql({ dialect: PostgreSQL }),
          editorTheme,
          ...(readOnly ? [EditorState.readOnly.of(true)] : []),
          Prec.highest(
            keymap.of([
              { key: 'Mod-Enter', run: () => (callbacks.current.onRun(), true) },
              {
                key: 'Shift-Alt-f',
                run: () => {
                  if (!callbacks.current.onFormat) return false;
                  callbacks.current.onFormat();
                  return true;
                },
              },
            ]),
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
            if ((update.selectionSet || update.docChanged) && callbacks.current.onCursorChange) {
              const head = update.state.selection.main.head;
              const lineObj = update.state.doc.lineAt(head);
              callbacks.current.onCursorChange({ line: lineObj.number, col: head - lineObj.from + 1 });
            }
          }),
          EditorView.contentAttributes.of({ 'aria-label': label }),
        ],
      }),
    });
    editor.scrollDOM.tabIndex = 0;
    view.current = editor;
    return () => editor.destroy();
    // Mount once; `value` changes are applied by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== value) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden [&_.cm-editor]:h-full" />;
}
