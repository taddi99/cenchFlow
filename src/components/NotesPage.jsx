import React, { useMemo, useState } from 'react';
import { FileText, Pencil, Plus, Search, Trash2, X } from 'lucide-react';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-[#1F2937] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const buttonClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors';

function NoteForm({ note, onSubmit, onCancel }) {
  const [title, setTitle] = useState(note?.title || '');
  const [content, setContent] = useState(note?.content || '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!title.trim() || !content.trim()) {
      setError('Both a title and note content are required.');
      return;
    }
    setIsSaving(true);
    const saveError = await onSubmit({ ...(note || {}), title: title.trim(), content: content.trim() });
    setIsSaving(false);
    if (saveError) setError(saveError);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="note-form-title" className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#111827] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="note-form-title" className="text-lg font-bold text-white">{note ? 'Edit note' : 'New note'}</h2>
            <p className="mt-1 text-sm text-slate-400">Keep a memo alongside your financial workspace.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
            Title
            <input autoFocus required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Ideas for next month" className={fieldClass} />
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
            Note
            <textarea required maxLength={5000} rows={8} value={content} onChange={(event) => setContent(event.target.value)} placeholder="Write your note..." className={`${fieldClass} resize-y`} />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-700 text-slate-300 hover:bg-slate-800`}>Cancel</button>
            <button disabled={isSaving} type="submit" className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-60`}>
              {isSaving ? 'Saving…' : note ? 'Save changes' : 'Save note'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function NotesPage({ notes, onCreate, onUpdate, onDelete }) {
  const [search, setSearch] = useState('');
  const [editingNote, setEditingNote] = useState(null);
  const [isCreating, setIsCreating] = useState(false);

  const filteredNotes = useMemo(() => notes
    .filter((note) => `${note.title} ${note.content}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')), [notes, search]);

  const submitNote = async (note) => {
    const error = editingNote ? await onUpdate(note) : await onCreate(note);
    if (!error) {
      setEditingNote(null);
      setIsCreating(false);
    }
    return error;
  };

  return (
    <section>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">Personal memos</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Notes</h1>
          <p className="mt-1 text-sm text-slate-400">Save reminders and ideas in your finance workspace.</p>
        </div>
        <button onClick={() => setIsCreating(true)} className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-500">
          <Plus className="h-4 w-4" /> New note
        </button>
      </div>

      <label className="relative mb-5 block max-w-lg">
        <span className="sr-only">Search notes</span>
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your notes" className={`${fieldClass} mt-0 pl-9`} />
      </label>

      {filteredNotes.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredNotes.map((note) => (
            <article key={note.id} className="flex min-h-52 flex-col rounded-xl border border-slate-800 bg-[#111827] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-brand-300" />
                  <h2 className="truncate font-semibold text-white">{note.title}</h2>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button onClick={() => setEditingNote(note)} aria-label={`Edit ${note.title}`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-brand-300">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => onDelete(note)} aria-label={`Delete ${note.title}`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-red-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-3 flex-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{note.content}</p>
              <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-500">
                Updated {note.updatedAt ? new Date(note.updatedAt).toLocaleDateString() : 'just now'}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 bg-[#111827] py-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">{notes.length ? 'No matching notes' : 'No notes yet'}</p>
          <p className="mt-1 text-sm text-slate-500">{notes.length ? 'Try another search.' : 'Create a note for reminders, plans, or ideas.'}</p>
        </div>
      )}

      {(isCreating || editingNote) && (
        <NoteForm
          key={editingNote?.id || 'new'}
          note={editingNote}
          onSubmit={submitNote}
          onCancel={() => {
            setIsCreating(false);
            setEditingNote(null);
          }}
        />
      )}
    </section>
  );
}
