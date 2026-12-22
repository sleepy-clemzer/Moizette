import { useState, type FormEvent } from 'react';
import { PlusIcon } from '../../components/Icons';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { CategoryIcon, Field, Screen, TypeSwitch } from '../../components/ui';
import { CATEGORY_COLORS } from '../../db/defaults';
import { saveCategory } from '../../db/repo';
import type { Category, EntryType } from '../../db/types';
import { cx, normalize, uuid } from '../../lib/utils';

export function CategoriesScreen({ categories }: { categories: Category[] }) {
  const [form, setForm] = useState<Category | 'new' | null>(null);
  const groups: [string, Category[]][] = [
    ['Dépenses', categories.filter((c) => c.type === 'expense' && !c.archived)],
    ['Revenus', categories.filter((c) => c.type === 'income' && !c.archived)],
    ['Masquées', categories.filter((c) => c.archived)],
  ];
  return (
    <Screen
      title="Catégories"
      back="#/reglages"
      action={<button aria-label="Ajouter une catégorie" className="grid size-11 place-items-center rounded-full bg-noisette text-sur-noisette" onClick={() => setForm('new')}><PlusIcon /></button>}
    >
      {groups.filter(([, list]) => list.length > 0).map(([title, list]) => (
        <section key={title} className="mb-5">
          <h2 className="mb-1.5 px-1 font-bold">{title}</h2>
          <ul className="carte divide-y divide-trait">
            {list.map((c) => (
              <li key={c.id}>
                <button className="ligne font-semibold" onClick={() => setForm(c)}><CategoryIcon category={c} />{c.name}</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {form && <CategoryForm initial={form === 'new' ? undefined : form} categories={categories} onClose={() => setForm(null)} />}
    </Screen>
  );
}

function CategoryForm({ initial, categories, onClose }: { initial: Category | undefined; categories: Category[]; onClose: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<EntryType>(initial?.type ?? 'expense');
  const [name, setName] = useState(initial?.name ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? '');
  const [color, setColor] = useState(initial?.color ?? CATEGORY_COLORS[0]!);
  const [error, setError] = useState('');

  async function save(archived: boolean) {
    const clean = name.trim();
    if (!clean) return setError('Donne un nom à la catégorie.');
    if (categories.some((c) => c.id !== initial?.id && c.type === type && normalize(c.name) === normalize(clean))) {
      return setError('Une catégorie porte déjà ce nom.');
    }
    await saveCategory({ ...initial, id: initial?.id ?? uuid(), name: clean, icon: icon.trim() || '🏷️', color, type, archived });
    onClose();
    toast({ message: archived ? `${clean} est masquée` : `${clean} est enregistrée` });
  }

  return (
    <Sheet label={initial ? 'Modifier la catégorie' : 'Nouvelle catégorie'} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); void save(initial?.archived ?? false); }}>
        <h2 className="text-xl font-bold">{initial ? 'Modifier la catégorie' : 'Nouvelle catégorie'}</h2>
        {!initial && <TypeSwitch value={type} onChange={setType} />}
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field label="Emoji"><input className="champ text-center" value={icon} maxLength={16} placeholder="🏷️" onChange={(e) => setIcon(e.target.value)} /></Field>
          <Field label="Nom"><input className="champ" value={name} maxLength={40} placeholder="Animaux" onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <fieldset>
          <legend className="mb-1 font-semibold">Couleur</legend>
          <div className="flex flex-wrap gap-1">
            {CATEGORY_COLORS.map((c, i) => (
              <button key={c} type="button" aria-label={`Couleur ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} className="grid size-11 place-items-center rounded-full">
                <span className={cx('size-8 rounded-full', c === color && 'ring-3 ring-texte ring-offset-2 ring-offset-fond')} style={{ backgroundColor: c }} />
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="font-semibold text-depasse">{error}</p>}
        <div className="flex flex-col gap-2">
          <button type="submit" className="btn-principal">Enregistrer</button>
          {initial && <button type="button" className="btn-second" onClick={() => void save(!initial.archived)}>{initial.archived ? 'Afficher à nouveau' : 'Masquer'}</button>}
          <button type="button" className="min-h-12 font-semibold" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  );
}
