import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-2xl font-bold">L’application s’est arrêtée</h1>
        <p className="text-doux">
          Tes données sont toujours sur ton téléphone. Recharge la page. Si l’erreur revient, vérifie que tu n’es pas en
          navigation privée.
        </p>
        <p className="rounded-2xl bg-creux p-3 text-sm break-words">{this.state.error.message}</p>
        <button className="btn-principal" onClick={() => location.reload()}>
          Recharger
        </button>
      </main>
    );
  }
}
