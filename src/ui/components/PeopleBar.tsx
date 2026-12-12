import { useState, type FormEvent } from 'react';
import type { Person } from '../../domain/types';
import { getPersonColor } from '../colors';

interface PeopleBarProps {
  people: Person[];
  onAddPerson: (name: string) => void;
  onRenamePerson: (id: string, name: string) => void;
  onRemovePerson: (id: string) => void;
}

export function PeopleBar({
  people,
  onAddPerson,
  onRenamePerson,
  onRemovePerson,
}: PeopleBarProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    const duplicate = people.some(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setError(`"${trimmed}" is already in the group.`);
      return;
    }

    onAddPerson(trimmed);
    setNewName('');
    setError(null);
  };

  const startEditing = (person: Person) => {
    setEditingId(person.id);
    setEditingDraft(person.name);
    setError(null);
  };

  const commitEdit = (person: Person) => {
    const trimmed = editingDraft.trim();
    setEditingId(null);
    if (!trimmed || trimmed === person.name) return;

    const duplicate = people.some(
      (p) => p.id !== person.id && p.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setError(`"${trimmed}" is already in the group.`);
      return;
    }
    onRenamePerson(person.id, trimmed);
  };

  return (
    <section className="card" aria-labelledby="people-heading">
      <div className="card-header">
        <div>
          <h2 id="people-heading" className="card-title">
            1. People
          </h2>
          <p className="card-subtitle">
            Add everyone splitting this receipt. Click a name to rename.
          </p>
        </div>
        <span className="count-pill">{people.length}</span>
      </div>

      <form className="inline-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="input"
          placeholder="Add person (e.g. Alice)"
          aria-label="Person name"
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            if (error) setError(null);
          }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={newName.trim() === ''}
        >
          + Add
        </button>
      </form>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {people.length === 0 ? (
        <p className="empty-hint">
          No people added yet. Add names above or click <strong>Load Sample</strong> to try it out.
        </p>
      ) : (
        <div className="chips-wrap" role="list" aria-label="People in split">
          {people.map((person) => {
            const color = getPersonColor(person.colorIndex);
            const isEditing = editingId === person.id;

            return (
              <div
                key={person.id}
                role="listitem"
                className="person-chip"
                style={{
                  backgroundColor: color.bg,
                  borderColor: color.border,
                  color: color.text,
                }}
              >
                <span
                  className="color-dot"
                  style={{ backgroundColor: color.dot }}
                  aria-hidden="true"
                />
                {isEditing ? (
                  <input
                    type="text"
                    className="chip-edit-input"
                    value={editingDraft}
                    autoFocus
                    aria-label={`Rename ${person.name}`}
                    onChange={(e) => setEditingDraft(e.target.value)}
                    onBlur={() => commitEdit(person)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(person);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="chip-name-btn"
                    onClick={() => startEditing(person)}
                    title="Click to rename"
                  >
                    {person.name}
                  </button>
                )}
                <button
                  type="button"
                  className="chip-remove-btn"
                  onClick={() => onRemovePerson(person.id)}
                  aria-label={`Remove ${person.name}`}
                  title={`Remove ${person.name}`}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
