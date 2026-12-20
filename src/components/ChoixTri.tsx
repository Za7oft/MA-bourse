import type { Tri } from '../types';

export function ChoixTri({ tri, onChange, avecTableau }: { tri: Tri; onChange: (t: Tri) => void; avecTableau: boolean }) {
  return (
    <label className="choix-tri">
      Trier
      <select value={tri} onChange={(e) => onChange(e.target.value as Tri)}>
        {avecTableau && <option value="tableau">comme mon tableau</option>}
        <option value="action">par action</option>
        <option value="date">par date</option>
      </select>
    </label>
  );
}
