import { useState } from 'react';
import { APP } from '../../../app.config';
import { CategoryIcon } from '../../components/ui';
import { DEFAULT_CATEGORIES } from '../../db/defaults';
import { finishOnboarding } from '../../db/repo';
import { cx } from '../../lib/utils';
import { MonthRuler } from '../dashboard/MonthBar';
import { InstallHelp, isInstalled } from './InstallHelp';

type Step = 'promise' | 'install' | 'categories';

export function Onboarding() {
  const [steps] = useState<Step[]>(() => (isInstalled() ? ['promise', 'categories'] : ['promise', 'install', 'categories']));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(() => new Set(DEFAULT_CATEGORIES.map((c) => c.id)));
  const [busy, setBusy] = useState(false);
  const step = steps[index]!;
  const next = () => {
    setIndex((i) => i + 1);
    scrollTo(0, 0);
  };
  const toggle = (id: string) =>
    setSelected((old) => {
      const copy = new Set(old);
      if (!copy.delete(id)) copy.add(id);
      return copy;
    });
  const hasExpense = DEFAULT_CATEGORIES.some((c) => c.type === 'expense' && selected.has(c.id));

  async function start() {
    setBusy(true);
    // Demande au navigateur de ne pas effacer les données s'il manque de place.
    void navigator.storage?.persist?.();
    await finishOnboarding(selected);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
      <div className="flex-1">
        {step === 'promise' && (
          <>
            <p className="flex items-center gap-3 text-xl font-bold"><img src="/icons/favicon.svg" alt="" className="size-12 rounded-2xl" />{APP.name}</p>
            <h1 className="mt-6 text-[2.5rem] leading-[1.1] font-extrabold tracking-tight">Sache toujours combien il te reste.</h1>
            <div className="mt-8 rounded-3xl bg-foret p-5 text-sur-foret">
              <p className="text-sur-foret-doux">Exemple au 18 du mois</p>
              <p className="mb-4 text-4xl font-extrabold tracking-tight">Il reste 412 €</p>
              <MonthRuler spent={788} planned={1200} days={30} day={18} />
            </div>
            <ul className="mt-8 space-y-4 text-lg">
              <li><strong>Tes données restent sur ton téléphone.</strong> Pas de compte, pas de banque à connecter, aucun suivi.</li>
              <li><strong>Une dépense en quelques secondes.</strong> Un montant, une catégorie, c’est enregistré.</li>
            </ul>
          </>
        )}
        {step === 'install' && (
          <>
            <h1 className="mt-6 text-3xl leading-tight font-extrabold tracking-tight">Ajoute l’application à ton écran d’accueil</h1>
            <p className="mt-3 mb-5 text-lg">
              Fais-le <strong>avant de commencer</strong>. Sur iPhone, l’application de l’écran d’accueil et Safari ne partagent pas leurs données : ce que tu saisis ici n’y apparaîtrait pas.
            </p>
            <InstallHelp />
            <p className="mt-4 text-doux">Une fois ajoutée, ferme cette page et ouvre l’application depuis son icône. Elle marche aussi sans connexion.</p>
          </>
        )}
        {step === 'categories' && (
          <>
            <h1 className="mt-6 text-3xl leading-tight font-extrabold tracking-tight">Garde les catégories qui te servent</h1>
            <p className="mt-2 mb-5 text-doux">Touche celles que tu veux retirer. Tu pourras les remettre ou en créer d’autres dans les réglages.</p>
            {(['expense', 'income'] as const).map((type) => (
              <section key={type} className="mb-5">
                <h2 className="mb-2 font-bold">{type === 'expense' ? 'Dépenses' : 'Revenus'}</h2>
                <div className="grid grid-cols-2 gap-2">
                  {DEFAULT_CATEGORIES.filter((c) => c.type === type).map((c) => {
                    const on = selected.has(c.id);
                    return (
                      <button key={c.id} aria-pressed={on} onClick={() => toggle(c.id)} className={cx('flex min-h-14 items-center gap-2 rounded-2xl border-2 px-2 text-left font-semibold', on ? 'border-texte bg-carte' : 'border-transparent bg-creux text-doux line-through')}>
                        <CategoryIcon category={c} className={cx('size-9 text-lg', !on && 'grayscale')} />
                        <span className="min-w-0 text-[0.9375rem] leading-tight">{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </>
        )}
      </div>
      <div className="sticky bottom-0 bg-fond pt-4">
        {step === 'categories' ? (
          <button className="btn-principal w-full" disabled={busy || !hasExpense} onClick={() => void start()}>
            {hasExpense ? 'Commencer' : 'Garde au moins une dépense'}
          </button>
        ) : (
          <button className={cx('w-full', step === 'install' ? 'btn-second' : 'btn-principal')} onClick={next}>
            {step === 'install' ? 'Continuer dans le navigateur' : 'Continuer'}
          </button>
        )}
      </div>
    </main>
  );
}
