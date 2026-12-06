import { describe, expect, it } from 'vitest';
import { isEditorView } from '../../framer/src/editorView.js';

describe('isEditorView', () => {
  it('the canvas and thumbnails are the editor, wherever they are served', () => {
    expect(isEditorView(true, 'example.com')).toBe(true);
  });

  it('Framer’s Preview window (served from framercanvas.com) is the editor', () => {
    expect(isEditorView(false, 'project-gedcerhbbhwwtd0u5iry.framercanvas.com')).toBe(true);
  });

  it('a published site is not the editor, on a framer.app or a custom domain', () => {
    expect(isEditorView(false, 'bashful-interfaces-188131.framer.app')).toBe(false);
    expect(isEditorView(false, 'www.example.com')).toBe(false);
  });

  it('a look-alike domain is not the editor', () => {
    expect(isEditorView(false, 'framercanvas.com.evil.example')).toBe(false);
    expect(isEditorView(false, 'notframercanvas.com')).toBe(false);
  });
});
