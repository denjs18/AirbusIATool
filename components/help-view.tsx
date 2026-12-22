"use client";

import DiagnosticPanel from "./diagnostic-panel";
import { ConfirmButton, Panel } from "./ui";
import type { Work } from "./use-work";

export function HelpView({ work }: { work: Work }) {
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Aide</h1>
        </div>
      </div>
      <Panel title="Comment ça marche">
        <ol className="steps-help">
          <li><b>Chargez le classeur</b> de votre équipe : une ligne par bloc de coversheet.</li>
          <li><b>Créez une coversheet</b> et cochez les exigences. Les textes viennent se placer.</li>
          <li><b>Pointez les chapitres</b> avec le document joint ouvert à côté. Entrée passe au repère suivant.</li>
          <li><b>Exportez en Word.</b> Un document incomplet porte la mention DRAFT et ses trous sont surlignés.</li>
          <li><b>En fin de campagne</b>, téléchargez le classeur enrichi : il servira à la prochaine édition.</li>
        </ol>
      </Panel>
      <Panel title="Écrire dans le classeur">
        <dl className="syntax">
          <dt><code>§x.x</code></dt>
          <dd>Un chapitre à pointer dans le document joint.</dd>
          <dt><code>§x.x[5.4]</code></dt>
          <dd>Le même, avec le chapitre de l&apos;édition précédente en rappel. Le rappel ne sort jamais dans la coversheet.</dd>
          <dt><code>{"{standard}"}</code></dt>
          <dd>Une valeur commune à la campagne, saisie une seule fois.</dd>
          <dt><code>ref. [2] §x.x</code></dt>
          <dd>Un chapitre du deuxième document joint.</dd>
        </dl>
      </Panel>
      <Panel
        title="Vos données"
        note="Les documents sont lus dans ce navigateur et ne sont envoyés nulle part. Le classeur et la campagne sont gardés sur ce poste. Les PDF ne le sont pas : il faut les rouvrir à chaque session."
        actions={<ConfirmButton onConfirm={work.eraseAll}>Tout effacer de ce poste</ConfirmButton>}
      >
        {null}
      </Panel>
      <DiagnosticPanel />
      <p className="muted">
        Cet outil aide à la rédaction. Il ne démontre pas la conformité et ne remplace pas la relecture d&apos;un
        ingénieur de certification.
      </p>
    </>
  );
}
