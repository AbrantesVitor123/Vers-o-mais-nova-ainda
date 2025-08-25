import React from 'react';

type ReferencePanelProps = {
  // adicione props reais depois, se houver
};

const ReferencePanel: React.FC<ReferencePanelProps> = () => {
  return (
    <aside className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-700 mb-2">References</h2>
      <p className="text-sm text-slate-500">
        Use este painel para notas, links e evidências ao responder às perguntas.
      </p>
    </aside>
  );
};

export default ReferencePanel;
export { ReferencePanel };
