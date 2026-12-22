/**
 * Bibliotheque de blocs types.
 *
 * D'un standard au suivant, une coversheet reprend la meme redaction : seuls
 * les paragraphes cites changent, parce que le document joint a ete reedite.
 * L'outil ne redige donc rien : il restitue le texte deja ecrit, avec ses
 * reperes de paragraphe laisses en blanc.
 *
 * Un bloc type associe un jeu d'exigences a son texte, pour un seul document
 * de certification. Le regroupement et la redaction ne sont pas deux notions
 * distinctes : dire que deux exigences vont ensemble, c'est dire qu'elles
 * partagent une justification.
 *
 * Une meme exigence traitee par deux documents donne deux blocs distincts :
 * la SSA et le rapport d'essais n'en disent pas la meme chose, et c'est le document qui
 * porte la redaction, pas l'exigence.
 *
 * Le texte depend de la combinaison retenue : les exigences A et B ensemble
 * appellent une redaction, l'exigence A seule en appelle une autre. Un bloc
 * type ne s'applique donc que si toutes ses exigences sont selectionnees.
 */
import {
  dedupeRequirements,
  isLooserCitation,
  parseRequirementList,
  requirementKey,
  sortRequirements,
} from "./requirements";
import type { MocId, RequirementGroup, RequirementRef } from "./types";

export interface BlockTemplate {
  /** Document de certification auquel le bloc appartient, ex. "SSA". */
  documentType: string;
  /**
   * Exigences couvertes par ce bloc, toutes requises pour qu'il s'applique.
   *
   * Les references sont conservees entieres, qualifieur et appendices compris :
   * c'est ce bloc qui dicte la citation produite dans la coversheet, donc
   * "CS 25.671(a) Amdt 23" doit ressortir tel qu'il a ete saisi. L'identifiant
   * seul ne sert qu'au rapprochement.
   */
  requirements: RequirementRef[];
  /**
   * Citation d'origine, quand elle dit plus que la liste des references :
   * "JAR 25.1309(a) as interpreted by CRI X-1 Appendix 1". Restituee mot pour
   * mot en tete du bloc.
   */
  citation?: string;
  /** Redaction memorisee, reperes de paragraphe compris. */
  text?: string;
  /**
   * Moyens de conformite propres au bloc.
   * Certaines coversheets les precisent bloc par bloc, quand ils different de
   * ceux du document ; a defaut, ceux du document s'appliquent.
   */
  mocIds?: MocId[];
  /** Coversheet d'origine, pour pouvoir remonter a la source. */
  source?: string;
}

/** Ce que le classeur sait d'un document de certification, hors blocs. */
export interface DocumentProfile {
  documentType: string;
  /** Nom complet, ex. "System Safety Assessment". */
  name?: string;
  mocIds?: MocId[];
  /** Phrase d'ouverture du Compliance Statement ; variables et reperes admis. */
  introduction?: string;
  /** Phrase de cloture, facultative. */
  conclusion?: string;
}

/** Ligne du tableau de conformite de l'ACP, saisie dans le classeur. */
export interface PlanLine {
  requirement: RequirementRef;
  documentType: string;
  mocIds: MocId[];
}

export interface TemplateLibrary {
  templates: BlockTemplate[];
  profiles?: DocumentProfile[];
  plan?: PlanLine[];
}

export const EMPTY_LIBRARY: TemplateLibrary = { templates: [] };

/** Normalise un document de certification : la casse ne doit pas separer deux blocs. */
export function normalizeDocumentType(documentType: string): string {
  return documentType.trim().toUpperCase();
}

/** Cle d'un jeu d'exigences, independante de leur ordre. */
export function blockKeyOf(requirements: RequirementRef[]): string {
  return requirements.map(requirementKey).sort().join("|");
}

export function templateKey(template: BlockTemplate): string {
  return `${normalizeDocumentType(template.documentType)}::${blockKeyOf(template.requirements)}`;
}

/** Documents de certification presents dans la bibliotheque, tries. */
export function documentTypesOf(library: TemplateLibrary): string[] {
  const named = [...library.templates, ...(library.profiles ?? [])];
  return [...new Set(named.map((t) => normalizeDocumentType(t.documentType)))].sort();
}

/** Fiche d'un document de certification, si le classeur en porte une. */
export function profileFor(
  library: TemplateLibrary,
  documentType: string,
): DocumentProfile | undefined {
  const type = normalizeDocumentType(documentType);
  return library.profiles?.find((p) => normalizeDocumentType(p.documentType) === type);
}

/** Blocs types d'un document de certification. */
export function templatesFor(library: TemplateLibrary, documentType: string): BlockTemplate[] {
  const type = normalizeDocumentType(documentType);
  return library.templates.filter((t) => normalizeDocumentType(t.documentType) === type);
}

/**
 * Textes interpretatifs toujours cites avec une exigence dans le classeur.
 *
 * "CS 25.1309(b) as interpreted by CRI ZZ-101 Appendix 2" fait deux references
 * mais une seule justification : cocher l'exigence sans son CRI ne donnerait
 * aucun texte, sans que le redacteur comprenne pourquoi.
 */
export function companionsOf(
  library: TemplateLibrary,
  documentType: string,
  requirement: RequirementRef,
): string[] {
  const key = requirementKey(requirement);
  const blocks = templatesFor(library, documentType)
    .map((template) => template.requirements)
    .filter((requirements) => requirements.some((r) => requirementKey(r) === key));
  const [first = []] = blocks;
  return first
    .filter((r) => !/^(CS|JAR|FAR)$/.test(r.kind))
    .map(requirementKey)
    .filter((other) => other !== key && blocks.every((b) => b.some((r) => requirementKey(r) === other)));
}

/**
 * Toutes les exigences qu'un document de certification sait couvrir.
 *
 * C'est la liste proposee au moment de preparer sa coversheet. Une citation
 * incomplete est rattachee a sa forme complete quand le classeur porte les
 * deux ; deux amendements ou deux appendices differents restent distincts.
 */
export function knownRequirementsFor(
  library: TemplateLibrary,
  documentType: string,
): RequirementRef[] {
  const cited = templatesFor(library, documentType).flatMap((t) => t.requirements);
  return sortRequirements(dedupeRequirements(cited));
}

/** Ajoute ou remplace des blocs types, un meme jeu d'exigences n'existant qu'une fois. */
export function mergeTemplates(
  library: TemplateLibrary,
  templates: BlockTemplate[],
): TemplateLibrary {
  const byKey = new Map(library.templates.map((t) => [templateKey(t), t]));
  for (const template of templates) {
    byKey.set(templateKey(template), {
      ...template,
      documentType: normalizeDocumentType(template.documentType),
    });
  }
  return { ...library, templates: [...byKey.values()] };
}

/** Retire un bloc type de la bibliotheque. */
export function forgetTemplate(
  library: TemplateLibrary,
  template: BlockTemplate,
): TemplateLibrary {
  const key = templateKey(template);
  return { ...library, templates: library.templates.filter((t) => templateKey(t) !== key) };
}

export interface AppliedBlock extends RequirementGroup {
  /** Bloc type a l'origine du texte, absent si rien n'etait memorise. */
  template?: BlockTemplate;
}

export interface TemplateMatch {
  blocks: AppliedBlock[];
  /** Exigences selectionnees sans bloc type connu. */
  uncovered: RequirementRef[];
}

/**
 * Confronte une selection d'exigences a la bibliotheque.
 *
 * Un bloc type ne s'applique que si toutes ses exigences sont selectionnees, et
 * s'efface devant un bloc plus large qui le contient : c'est ce qui permet a
 * {A, B} et a {A} seule d'appeler deux redactions differentes.
 *
 * Deux blocs qui se recoupent sans se contenir s'appliquent tous les deux. Le
 * cas est courant : une meme exigence justifiee une fois au titre de
 * l'appendice 1 d'un CRI et une fois au titre de l'appendice 3.
 *
 * Un bloc retenu cite ses propres references, pas celles de la selection : la
 * coversheet reprend ainsi ce qui a ete saisi dans le classeur.
 *
 * `excluded` porte les cles de blocs que le redacteur a retires. Un bloc large
 * ecarte laisse alors la place aux blocs plus petits qu'il masquait.
 *
 * Les exigences sans bloc type connu forment chacune leur propre bloc, sans
 * texte : l'outil ne redige pas a la place du redacteur.
 */
export function applyTemplates(
  documentType: string,
  requirements: RequirementRef[],
  library: TemplateLibrary,
  excluded: string[] = [],
): TemplateMatch {
  // Position dans la selection, en rattachant une citation incomplete a la
  // citation complete selectionnee.
  const positionOf = (requirement: RequirementRef): number =>
    requirements.findIndex(
      (wanted) =>
        requirementKey(wanted) === requirementKey(requirement) ||
        isLooserCitation(requirement, wanted),
    );

  const complete = templatesFor(library, documentType)
    .filter((template) => !excluded.includes(blockKeyOf(template.requirements)))
    .map((template) => ({
      template,
      positions: new Set(template.requirements.map(positionOf)),
    }))
    .filter(({ positions }) => positions.size > 0 && !positions.has(-1));

  const retained = complete.filter(
    (candidate) =>
      !complete.some(
        (other) =>
          other.positions.size > candidate.positions.size &&
          [...candidate.positions].every((position) => other.positions.has(position)),
      ),
  );

  const covered = new Set(retained.flatMap(({ positions }) => [...positions]));
  const uncovered = requirements.filter((_, index) => !covered.has(index));

  const placed = [
    ...retained.map(({ template, positions }) => ({
      position: Math.min(...positions),
      block: {
        requirements: template.requirements,
        citation: template.citation,
        mocIds: template.mocIds ?? [],
        justification: template.text,
        template,
      } as AppliedBlock,
    })),
    ...uncovered
      // Un bloc retire a la main ne revient pas sous forme de bloc vide.
      .filter((requirement) => !excluded.includes(blockKeyOf([requirement])))
      .map((requirement) => ({
        position: requirements.indexOf(requirement),
        block: { requirements: [requirement], mocIds: [] } as AppliedBlock,
      })),
  ].sort((a, b) => a.position - b.position);

  return { blocks: placed.map(({ block }) => block), uncovered };
}

/**
 * Relit une bibliotheque venue d'un fichier JSON.
 *
 * Trois formes sont acceptees pour les exigences d'un bloc : les references
 * completes telles que l'outil les exporte, des citations en clair pour un
 * fichier ecrit a la main ("CS 25.671(a) Amdt 23"), et le champ
 * "requirementIds" des exports produits avant que les blocs ne portent leurs
 * references entieres. Un ancien fichier est relu plutot que rejete, quitte a
 * ne pas retrouver un qualifieur qu'il n'avait jamais enregistre.
 *
 * Renvoie undefined si la forme n'est pas exploitable du tout.
 */
export function coerceLibrary(value: unknown): TemplateLibrary | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const candidate = (value as { templates?: unknown }).templates;
  if (!Array.isArray(candidate)) return undefined;

  const templates: BlockTemplate[] = [];
  for (const entry of candidate) {
    if (typeof entry !== "object" || entry === null) return undefined;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.documentType !== "string") return undefined;

    const cited = Array.isArray(raw.requirements) ? raw.requirements : raw.requirementIds;
    if (!Array.isArray(cited) || cited.length === 0) return undefined;

    const requirements: RequirementRef[] = [];
    for (const item of cited) {
      if (typeof item === "string") {
        // Citation en clair : relue par le meme analyseur que les documents,
        // donc "CS 25.0671(a) amdt. 23" donne la meme exigence qu'ailleurs.
        const parsed = parseRequirementList(item);
        if (parsed.length !== 1) return undefined;
        requirements.push(parsed[0]);
      } else if (
        typeof item === "object" &&
        item !== null &&
        typeof (item as RequirementRef).id === "string"
      ) {
        requirements.push(item as RequirementRef);
      } else {
        return undefined;
      }
    }

    templates.push({
      documentType: raw.documentType,
      requirements,
      text: typeof raw.text === "string" ? raw.text : undefined,
      mocIds: Array.isArray(raw.mocIds) ? raw.mocIds.map(String) : undefined,
      citation: typeof raw.citation === "string" ? raw.citation : undefined,
      source: typeof raw.source === "string" ? raw.source : undefined,
    });
  }

  return {
    templates,
    profiles: coerceProfiles((value as { profiles?: unknown }).profiles),
    plan: coercePlan((value as { plan?: unknown }).plan),
  };
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
    : [];
}

const optionalText = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const optionalMoc = (value: unknown) => (Array.isArray(value) ? value.map(String) : undefined);

function coerceProfiles(value: unknown): DocumentProfile[] | undefined {
  const profiles = records(value)
    .filter((raw) => typeof raw.documentType === "string")
    .map((raw) => ({
      documentType: String(raw.documentType),
      name: optionalText(raw.name),
      mocIds: optionalMoc(raw.mocIds),
      introduction: optionalText(raw.introduction),
      conclusion: optionalText(raw.conclusion),
    }));
  return profiles.length ? profiles : undefined;
}

function coercePlan(value: unknown): PlanLine[] | undefined {
  const plan = records(value)
    .filter(
      (raw) =>
        typeof raw.documentType === "string" &&
        typeof (raw.requirement as RequirementRef | undefined)?.id === "string",
    )
    .map((raw) => ({
      requirement: raw.requirement as RequirementRef,
      documentType: String(raw.documentType),
      mocIds: optionalMoc(raw.mocIds) ?? [],
    }));
  return plan.length ? plan : undefined;
}
