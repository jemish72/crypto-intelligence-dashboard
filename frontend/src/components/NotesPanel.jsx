import React, { useState } from 'react';
import { saveNote } from '../services/api';

/**
 * Notes input + list for the trading journal.
 */
export default function NotesPanel({ symbol, notes = [], onNoteSaved }) {
    const [text, setText] = useState('');
    const [emotion, setEmotion] = useState('neutral');
    const [saving, setSaving] = useState(false);

    const emotions = ['calm', 'neutral', 'fomo', 'fear', 'greed'];

    const handleSave = async () => {
        if (!text.trim()) return;
        setSaving(true);
        try {
            await saveNote({ symbol, text: text.trim(), emotion, tag: 'analysis' });
            setText('');
            setEmotion('neutral');
            if (onNoteSaved) onNoteSaved();
        } catch (err) {
            console.error(err);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="card">
            <div className="card-title" style={{ marginBottom: '1rem' }}>📝 Trading Notes</div>

            <div className="form-group">
                <textarea
                    className="form-textarea"
                    placeholder="Write your analysis, observations, or emotional state…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={3}
                />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>Emotion:</span>
                {emotions.map(em => (
                    <button
                        key={em}
                        className={`btn btn-sm ${emotion === em ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setEmotion(em)}
                        style={{ textTransform: 'capitalize', padding: '0.25rem 0.6rem' }}
                    >
                        {em === 'calm' ? '😌' : em === 'fomo' ? '🤩' : em === 'fear' ? '😰' : em === 'greed' ? '🤑' : '😐'} {em}
                    </button>
                ))}
            </div>

            <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving || !text.trim()}>
                {saving ? 'Saving…' : 'Save Note'}
            </button>

            {notes.length > 0 && (
                <div className="notes-list" style={{ marginTop: '1rem' }}>
                    {notes.map((note) => (
                        <div key={note.id} className="note-item">
                            <div style={{ fontSize: '0.88rem' }}>{note.text}</div>
                            <div className="note-meta">
                                <span className={`emotion-tag ${note.emotion}`}>
                                    {note.emotion}
                                </span>
                                <span className="note-time">
                                    {new Date(note.created_at).toLocaleDateString()} {new Date(note.created_at).toLocaleTimeString()}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
