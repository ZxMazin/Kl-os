// Mini-correcteur Kléos : correction automatique gratuite, sans IA et hors ligne.
// Il repère des erreurs de langue fréquentes (règles écrites à la main pour chaque langue)
// et vérifie la structure du texte selon le type de devoir. Il ne comprend pas le sens :
// sa note est indicative. Option : orthographe et grammaire par LanguageTool (service en ligne gratuit).
import type { WritingTask } from './content';
import type { AiCorrection, AiLang, AiPoint } from './writing';
import type { SubjectId } from './subject';

type Task = Pick<WritingTask, 'kind' | 'minWords' | 'book'>;

/** Règle de langue : motif → correction (fonction ou texte avec $1…), explication, fiche. */
interface Rule {
  re: RegExp;
  fix?: string | ((m: RegExpExecArray) => string);
  why: string;
  fiche: string;
  /** faux positif connu : ignorer ce passage */
  skip?: (m: RegExpExecArray) => boolean;
}

const NOT_VERB_ER = new Set(['hi', 'm', 'f', 'ch', 'premi', 'derni', 'lég', 'enti', 'fi', 'hiv', 'sup', 'am', 'ét', 'all', 'aut', 'mêm', 'av', 'l', 'p', 'v']);
const NOT_PARTICIPLE = new Set(['côté', 'été', 'café', 'clé', 'degré', 'marché', 'procédé', 'résumé', 'thé', 'blé', 'pré', 'bébé', 'carré', 'comité', 'congé', 'défilé', 'employé', 'fossé', 'passé', 'arrêté', 'canapé', 'lycé', 'épée']);
const ED_NOT_PAST = new Set(['need', 'feed', 'proceed', 'succeed', 'exceed', 'bleed', 'breed', 'speed', 'seed', 'heed', 'shed', 'wed', 'embed', 'indeed']);
const DE_BEFORE_SUB = new Set(['so', 'ohne', 'anstatt', 'statt', 'nur', 'gerade', 'auch', 'aber', 'und', 'oder', 'als', 'außer', 'ausser', 'bis', 'zumal']);

const AUX_DE = 'habe|hast|hat|haben|habt|bin|bist|ist|sind|seid|kann|kannst|können|könnt|will|willst|wollen|muss|musst|müssen|darf|darfst|dürfen|soll|sollst|sollen|war|warst|waren|hatte|hatten|werde|wirst|wird|werden|möchte|möchten|gehe|geht|gehen|mache|macht|machen';
const PRON_DE = 'ich|du|er|sie|es|wir|ihr|man';

export const RULES: Record<SubjectId, Rule[]> = {
  fr: [
    { re: /\b(a|ont|avons|avez|as|ai)\s+(\p{L}+)er\b/giu, fix: (m) => `${m[1]} ${m[2]}é`, skip: (m) => NOT_VERB_ER.has(m[2].toLowerCase()), why: 'Après l’auxiliaire avoir, on met le participe passé (-é), pas l’infinitif. Astuce : remplace par « vendu ».', fiche: 'fr-homophones' },
    { re: /\b(pour|de|sans|à|par|afin de|peut|doit|veut|faut|va|vont)\s+(\p{L}{2,})é\b/giu, fix: (m) => `${m[1]} ${m[2]}er`, skip: (m) => /t$/i.test(m[2]) || /^\p{Lu}/u.test(m[2]) || NOT_PARTICIPLE.has((m[2] + 'é').toLowerCase()), why: 'Après une préposition ou un verbe comme pouvoir, devoir, vouloir, aller : infinitif (-er). Astuce : remplace par « vendre ».', fiche: 'fr-homophones' },
    { re: /\bsi (j'|je |tu |il |elle |on |nous |vous |ils |elles )(\p{L}+)(rais|rait|rions|riez|raient)\b/giu, why: 'Après « si » de condition, pas de conditionnel : « si j’avais », « si nous pouvions » (imparfait).', fiche: 'fr-temps' },
    { re: /\baprès qu['’](il|elle|ils|elles|on) (soit|soient|ait|aient)\b/giu, why: '« Après que » se construit avec l’indicatif : « après qu’il est parti ».', fiche: 'fr-subjonctif' },
    { re: /\bmalgré que\b/giu, fix: 'bien que', why: '« Malgré que » est fautif à l’écrit soutenu : écris « bien que » (+ subjonctif).', fiche: 'fr-subjonctif' },
    { re: /\b(ce )?que (j'ai|tu as|il a|elle a|on a|nous avons|vous avez|ils ont) besoin\b/giu, fix: (m) => `${m[1] ?? ''}dont ${m[2]} besoin`, why: 'Avoir besoin **de** → pronom relatif « dont ».', fiche: 'fr-relatifs' },
    { re: /\b(ce )?que (je|tu|il|elle|on|nous|vous|ils|elles) (parle|parles|parlons|parlez|parlent)\b/giu, fix: (m) => `${m[1] ?? ''}dont ${m[2]} ${m[3]}`, why: 'Parler **de** quelque chose → « dont ».', fiche: 'fr-relatifs' },
    { re: /\bleurs (a|ai|ont|est|sont|dit|donne|donnent|parle|parlent|explique|montre)\b/giu, fix: (m) => `leur ${m[1]}`, why: '« Leur » devant un verbe (= à eux) est invariable.', fiche: 'fr-homophones' },
    { re: /\bse rappel(le|les|lent|er|ait)? de\b/giu, why: 'On se rappelle **quelque chose** (sans « de ») ; on se souvient **de** quelque chose.', fiche: 'fr-registres-langue' },
    { re: /\bpallier à\b/giu, fix: 'pallier', why: 'Pallier un problème (transitif direct), sans « à ».', fiche: 'fr-registres-langue' },
    { re: /\bau niveau d[eu]\b/giu, why: 'Tic d’écrit : préfère « en ce qui concerne », « sur le plan de », ou une tournure plus précise.', fiche: 'fr-registres-langue' },
    { re: /\b(ça|ca)\b/giu, fix: 'cela', why: '« Ça » est familier : à l’écrit, écris « cela ».', fiche: 'fr-registres-langue' },
    { re: /\b(bouquin|bosser|truc|trucs|super|genre|kiffer?|nul|nulle|pote|potes|flic|flics)\b/giu, why: 'Mot familier : choisis un terme courant ou soutenu.', fiche: 'fr-registres-langue' },
    { re: /\bil y a (beaucoup|plein) de\b/giu, why: 'Tournure lourde et vague : remplace « il y a beaucoup de » par un verbe précis (abonder, foisonner…).', fiche: 'fr-registres-langue' },
    { re: /\bplein de\b/giu, fix: 'beaucoup de', why: '« Plein de » est familier.', fiche: 'fr-registres-langue' },
    { re: /\b(l'auteur|le narrateur|le poète|l'héroïne|le héros) (il|elle)\b/giu, fix: (m) => m[1], why: 'Ne reprends pas le sujet par un pronom (« l’auteur il… ») : c’est de l’oral.', fiche: 'fr-registres-langue' },
    { re: /\b(est-ce que)\b/giu, why: 'À l’écrit soutenu, préfère l’inversion du sujet (« Phèdre est-elle coupable ? »).', fiche: 'fr-registres-langue' },
    { re: /\bquand même\b/giu, why: '« Quand même » est oral : écris « pourtant », « cependant », « tout de même ».', fiche: 'fr-connecteurs' },
    { re: /\bmais (cependant|pourtant|néanmoins|toutefois)\b/giu, fix: (m) => m[1], why: 'Double connecteur d’opposition : garde-en un seul.', fiche: 'fr-connecteurs' },
    { re: /\bde tout temps\b/giu, why: 'Amorce banale et fausse (« De tout temps… ») : commence par un fait, une citation, une date précise.', fiche: 'fr-dissertation' },
    { re: /\b(\p{L}+) ,/gu, fix: (m) => `${m[1]},`, why: 'Pas d’espace avant la virgule.', fiche: 'fr-ponctuation' },
  ],
  en: [
    { re: /\b(he|she|it) don't\b/giu, fix: (m) => `${m[1]} doesn't`, why: '3rd person singular: **doesn’t**.', fiche: 'en-present' },
    { re: /\b(he|she|it) (have)\b/giu, fix: (m) => `${m[1]} has`, why: '3rd person singular: **has**.', fiche: 'en-present' },
    { re: /\b(people|police) (is|was|has)\b/giu, fix: (m) => `${m[1]} ${({ is: 'are', was: 'were', has: 'have' } as Record<string, string>)[m[2].toLowerCase()]}`, why: '“People” and “the police” are plural.', fiche: 'en-present' },
    { re: /\bI am agree\b/giu, fix: 'I agree', why: '“Agree” is a verb: **I agree** (pas « I am agree »).', fiche: 'en-fauxamis' },
    { re: /\bsince (\d+|two|three|four|five|six|ten|many|several) (years|months|weeks|days|hours)\b/giu, fix: (m) => `for ${m[1]} ${m[2]}`, why: 'Durée → **for** ; point de départ → **since** (since 2020).', fiche: 'en-perfect' },
    { re: /\b(did|didn't|did not|does|doesn't|does not|do|don't|do not) (\p{L}+ed|went|saw|came|took|made|said|knew|thought|wrote|gave|found|told|felt|left)\b/giu, skip: (m) => ED_NOT_PAST.has(m[2].toLowerCase()), why: 'Après do / does / did, le verbe est à la base verbale (didn’t **go**, does he **know**).', fiche: 'en-past' },
    { re: /\b(can|could|must|should|will|would|may|might) to (\p{L}+)\b/giu, fix: (m) => `${m[1]} ${m[2]}`, why: 'Pas de « to » après un modal.', fiche: 'en-modals' },
    { re: /\bexplain (me|him|her|us|them)\b/giu, fix: (m) => `explain to ${m[1]}`, why: 'explain **something to** somebody.', fiche: 'en-prepositions' },
    { re: /\bdepend(s|ed|ing)? of\b/giu, fix: (m) => `depend${m[1] ?? ''} on`, why: 'depend **on**.', fiche: 'en-prepositions' },
    { re: /\bin the other hand\b/giu, fix: 'on the other hand', why: '**On** the other hand.', fiche: 'en-linking' },
    { re: /\b(informations|advices|knowledges|furnitures|homeworks|evidences)\b/giu, fix: (m) => m[1].slice(0, -1), why: 'Nom indénombrable : jamais de -s.', fiche: 'en-articles' },
    { re: /\bmore (better|worse|easier|bigger|smaller)\b/giu, fix: (m) => m[1], why: 'Double comparatif : « better » suffit.', fiche: 'en-wordorder' },
    { re: /\bthe most of\b/giu, fix: 'most of', why: '« la plupart de » = **most of** (sans the).', fiche: 'en-articles' },
    { re: /\bthe (society|nature|life|love|freedom|happiness|power) (is|was|has|can|cannot)\b/giu, fix: (m) => `${m[1]} ${m[2]}`, why: 'Sens général : pas de « the » (Society is…, Freedom is…).', fiche: 'en-articles' },
    { re: /\b(gonna|wanna|gotta|kinda)\b/giu, why: 'Familier : à l’écrit, going to / want to.', fiche: 'en-linking' },
    { re: /\bactually\b/giu, why: 'Faux ami : « actually » = en fait (pas « actuellement » = currently). Vérifie le sens.', fiche: 'en-fauxamis' },
    { re: /\beventually\b/giu, why: 'Faux ami : « eventually » = finalement (pas « éventuellement » = possibly). Vérifie le sens.', fiche: 'en-fauxamis' },
    { re: /(^|[.!?]\s+|\s)i(\s|')/gu, fix: (m) => `${m[1]}I${m[2]}`, why: 'Le pronom **I** prend toujours une majuscule.', fiche: 'en-present' },
  ],
  de: [
    { re: new RegExp(`\\b(weil|dass|daß|obwohl|wenn|ob|als|damit|nachdem|bevor|während|da) (${PRON_DE}) (${AUX_DE})(?= \\p{L})`, 'giu'), why: 'Dans une subordonnée (weil, dass, obwohl, wenn…), le verbe conjugué va **à la fin** : « weil ich keine Zeit **habe** ».', fiche: 'verbletzt' },
    { re: /\b(habe|hast|hat|haben|habt|hatte|hatten) (\p{L}+ ){0,3}(gegangen|gefahren|gekommen|geblieben|gewesen|geworden|gelaufen|geflogen|gestorben|passiert|aufgestanden|eingeschlafen|gereist|gefallen)\b/giu, why: 'Verbes de déplacement / changement d’état : parfait avec **sein** (ich **bin** gegangen).', fiche: 'perfekt' },
    { re: /(\p{L}+)\s(dass|daß|weil|obwohl|damit|nachdem|sodass)\b/giu, fix: (m) => `${m[1]}, ${m[2]}`, skip: (m) => DE_BEFORE_SUB.has(m[1].toLowerCase()), why: 'Virgule obligatoire avant une subordonnée (…, dass / …, weil).', fiche: 'hs-ns' },
    { re: /\b(sagt|sagte|glaube|glaubt|denke|denkt|weiß|weiss|meint|meine|hoffe|hofft|finde|findet), das (ich|du|er|sie|es|wir|ihr|man)\b/giu, fix: (m) => `${m[1]}, dass ${m[2]}`, why: 'Conjonction « que » = **dass** (deux s) ; « das » est article ou pronom.', fiche: 'konnektoren' },
    { re: /\bwenn (ich|er|sie) (klein|jung|ein Kind) war\b/giu, why: 'Événement unique dans le passé : **als** (als ich klein war).', fiche: 'konnektoren' },
    { re: /\b(Deshalb|Deswegen|Trotzdem|Dann|Danach|Außerdem|Ausserdem|Daher|Darum|Heute|Gestern|Morgen|Leider|Jetzt) (ich|du|er|sie|es|wir|ihr|man) /gu, why: 'Verbe en 2e position : après un adverbe en tête, inversion (« Deshalb **habe** ich… »).', fiche: 'verbzweit' },
  ],
};

const CONNECTORS: Record<SubjectId, string[]> = {
  fr: ['d’abord', "d'abord", 'ensuite', 'enfin', 'de plus', 'en outre', 'par ailleurs', 'cependant', 'pourtant', 'toutefois', 'néanmoins', 'en revanche', 'certes', 'car', 'en effet', 'puisque', 'donc', 'ainsi', 'par conséquent', 'c’est pourquoi', "c'est pourquoi", 'par exemple', 'notamment', 'en somme', 'en définitive', 'bref', 'alors que', 'bien que', 'tandis que'],
  en: ['firstly', 'first of all', 'secondly', 'moreover', 'furthermore', 'in addition', 'however', 'nevertheless', 'although', 'whereas', 'on the other hand', 'therefore', 'thus', 'consequently', 'as a result', 'because', 'since', 'for example', 'for instance', 'such as', 'in conclusion', 'to sum up', 'finally', 'even though', 'despite', 'in contrast'],
  de: ['zuerst', 'außerdem', 'ausserdem', 'darüber hinaus', 'zudem', 'aber', 'jedoch', 'trotzdem', 'dennoch', 'obwohl', 'während', 'weil', 'da', 'denn', 'deshalb', 'deswegen', 'daher', 'folglich', 'sodass', 'so dass', 'zum beispiel', 'beispielsweise', 'einerseits', 'andererseits', 'zusammenfassend', 'schließlich', 'schliesslich', 'dass', 'nicht nur', 'sowohl'],
};

const FIGURES = ['métaphore', 'comparaison', 'personnification', 'allégorie', 'antithèse', 'oxymore', 'chiasme', 'anaphore', 'gradation', 'hyperbole', 'litote', 'euphémisme', 'ironie', 'métonymie', 'synecdoque', 'périphrase', 'allitération', 'assonance', 'champ lexical', 'enjambement', 'rejet', 'césure', 'alexandrin', 'rythme', 'parallélisme', 'accumulation', 'énumération', 'apostrophe', 'question rhétorique', 'registre', 'focalisation', 'imparfait', 'passé simple', 'présent', 'pronom', 'ponctuation', 'antiphrase', 'hypallage', 'zeugma', 'diérèse', 'rime', 'sonnet', 'tirade', 'stichomythie', 'didascalie', 'discours indirect libre'];
const FIGURES_EN = ['metaphor', 'simile', 'personification', 'imagery', 'symbol', 'irony', 'euphemism', 'alliteration', 'repetition', 'hyperbole', 'contrast', 'tone', 'narrator', 'point of view', 'first-person', 'third-person', 'foreshadowing', 'dialogue', 'juxtaposition', 'rhetorical question', 'oxymoron', 'antithesis'];
const ANALYSIS_FR = ['souligne', 'traduit', 'suggère', 'met en évidence', 'met en valeur', 'révèle', 'montre', 'illustre', 'dénonce', 'exprime', 'renforce', 'crée', 'insiste', 'évoque', 'connote', 'symbolise', 'accentue', 'produit'];
const ANALYSIS_EN = ['suggests', 'shows', 'highlights', 'emphasises', 'emphasizes', 'reveals', 'conveys', 'implies', 'illustrates', 'reflects', 'creates', 'portrays', 'depicts', 'symbolises', 'symbolizes', 'underlines', 'stresses'];
const STOP: Record<SubjectId, Set<string>> = {
  fr: new Set('le la les un une des de du et à au aux en est sont a ont il elle ils elles on que qui ne pas se sa son ses leur leurs ce cette ces dans pour par sur avec plus mais ou où comme nous vous je tu y lui être avoir fait tout tous très bien aussi même dont si l d qu n s c j m t'.split(' ')),
  en: new Set('the a an and or but of to in on at for with is are was were be been it its this that these those he she they we you i his her their our my as by from not no so if than then there have has had do does did can will would which who whom what when where while also very more most into about up out'.split(' ')),
  de: new Set('der die das den dem des ein eine einen einem einer und oder aber nicht ist sind war waren sein hat haben ich du er sie es wir ihr man in im an am auf aus bei mit nach von zu zum zur für über unter auch so wie als dass sich mich dich uns euch noch nur sehr schon wenn weil was wer wo'.split(' ')),
};

export interface MiniOptions {
  subject: SubjectId;
  /** Noms communs allemands (pour vérifier les majuscules) */
  nouns?: string[];
}

const words = (s: string) => s.match(/[\p{L}'’-]+/gu) ?? [];
const sentences = (s: string) => s.split(/(?<=[.!?…])\s+/).map((x) => x.trim()).filter((x) => words(x).length > 0);
const paragraphs = (s: string) => s.split(/\n\s*\n|\n(?=\s*\S)/).map((x) => x.trim()).filter(Boolean);
const lc = (s: string) => s.toLowerCase().replace(/’/g, "'");
function countOf(text: string, list: string[]) {
  const t = ' ' + lc(text).replace(/[^\p{L}'\s-]/gu, ' ').replace(/\s+/g, ' ') + ' ';
  return list.filter((k) => t.includes(' ' + lc(k) + ' ')).length;
}
const quoteCount = (s: string) => (s.match(/«[^»]{2,}»|“[^”]{2,}”|"[^"]{2,}"|„[^“]{2,}“/g) ?? []).length;

// En JavaScript, \b ne connaît pas les lettres accentuées (é, ç, ü…) : on le remplace par une frontière Unicode.
const B = '(?:(?<=\\p{L})(?!\\p{L})|(?<!\\p{L})(?=\\p{L}))';
const uni = (re: RegExp) => new RegExp(re.source.replace(/\\b/g, B), re.flags.includes('u') ? re.flags : re.flags + 'u');
for (const list of Object.values(RULES)) for (const r of list) r.re = uni(r.re);

/** Erreurs de langue repérées par les règles (avec position, pour la version corrigée). */
export function languageIssues(text: string, o: MiniOptions): (AiLang & { at: number; len: number; fixable: boolean })[] {
  const out: (AiLang & { at: number; len: number; fixable: boolean })[] = [];
  for (const r of RULES[o.subject]) {
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    let n = 0;
    while ((m = r.re.exec(text)) && n++ < 6) {
      if (m[0].length === 0) r.re.lastIndex++;
      if (r.skip?.(m)) continue;
      const fix = typeof r.fix === 'function' ? r.fix(m) : r.fix;
      out.push({ extrait: m[0].trim(), correction: fix ?? '(à reformuler)', explication: r.why.replace(/\*\*/g, ''), fiche: r.fiche, at: m.index, len: m[0].length, fixable: fix !== undefined });
    }
  }
  // allemand : noms communs sans majuscule
  if (o.subject === 'de' && o.nouns?.length) {
    const set = new Set(o.nouns.map((n) => n.toLowerCase()));
    const seen = new Set<string>();
    for (const m of text.matchAll(/(^|[^.!?\n]\s)(\p{Ll}[\p{L}]+)/gu)) {
      const w = m[2];
      if (set.has(w) && !seen.has(w) && seen.size < 6) {
        seen.add(w);
        const at = (m.index ?? 0) + m[1].length;
        out.push({ extrait: w, correction: w[0].toUpperCase() + w.slice(1), explication: 'Les noms communs prennent une majuscule en allemand.', fiche: 'nomen', at, len: w.length, fixable: true });
      }
    }
  }
  // doublons (même passage repéré deux fois)
  const keep = new Map<string, (typeof out)[number]>();
  for (const x of out) if (!keep.has(`${x.at}`)) keep.set(`${x.at}`, x);
  return [...keep.values()].sort((a, b) => a.at - b.at);
}

function applyFixes(text: string, issues: { at: number; len: number; correction: string; extrait: string; fixable: boolean }[]) {
  let out = '';
  let pos = 0;
  for (const i of issues) {
    if (!i.fixable || i.at < pos) continue;
    const orig = text.slice(i.at, i.at + i.len);
    const lead = orig.match(/^\s*/)![0];
    const trail = orig.match(/\s*$/)![0];
    let rep = i.correction;
    if (/^\p{Lu}/u.test(orig.trim()) && /^\p{Ll}/u.test(rep)) rep = rep[0].toUpperCase() + rep.slice(1);
    out += text.slice(pos, i.at) + lead + rep + trail;
    pos = i.at + i.len;
  }
  return out + text.slice(pos);
}

/** Correction complète (langue + contenu + méthode), au format de la correction par IA. */
export function miniCorrect(task: Task, text: string, o: MiniOptions): AiCorrection {
  const s = o.subject;
  const ws = words(text);
  const nWords = ws.length;
  const sents = sentences(text);
  const paras = paragraphs(text);
  const quotes = quoteCount(text);
  const conn = countOf(text, CONNECTORS[s]);
  const langue = languageIssues(text, o);
  const contenu: AiPoint[] = [];
  const methode: AiPoint[] = [];
  const forts: string[] = [];
  let score = 0; // points de méthode et de contenu (négatifs = défauts)

  const fDiss = s === 'fr' ? 'fr-dissertation' : s === 'en' ? 'en-analysis' : 'konnektoren';
  const fCom = s === 'fr' ? 'fr-commentaire' : s === 'en' ? 'en-analysis' : '';
  const fConn = s === 'fr' ? 'fr-connecteurs' : s === 'en' ? 'en-linking' : 'konnektoren';
  const fStyle = s === 'fr' ? 'fr-registres-langue' : s === 'en' ? 'en-analysis' : 'c2-gehobener-stil';

  // ---- longueur
  const min = task.minWords ?? 0;
  if (min && nWords < min * 0.7) {
    contenu.push({ point: `Texte trop court (${nWords} mots pour ${min} conseillés)`, conseil: 'Développe davantage tes idées : chaque idée a besoin d’un exemple et d’une explication.', fiche: '' });
    score -= 2;
  } else if (min && nWords >= min) {
    forts.push('La longueur demandée est respectée.');
    score += 1;
  }

  // ---- phrases
  const lens = sents.map((x) => words(x).length);
  const long = sents.filter((_, i) => lens[i] > 40);
  if (long.length) {
    methode.push({ point: `${long.length} phrase${long.length > 1 ? 's' : ''} très longue${long.length > 1 ? 's' : ''} (plus de 40 mots)`, conseil: `Coupe-la ou structure-la avec la ponctuation. Début : « ${long[0].split(/\s+/).slice(0, 8).join(' ')}… »`, fiche: s === 'fr' ? 'fr-ponctuation' : s === 'de' ? 'hs-ns' : 'en-relatives' });
    score -= 1;
  }
  const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
  if (sents.length >= 5 && avg < 8 && task.kind !== 'creative') {
    methode.push({ point: 'Phrases très courtes et juxtaposées', conseil: 'Relie tes idées avec des connecteurs et des subordonnées pour montrer la logique du raisonnement.', fiche: s === 'de' ? 'hs-ns' : fConn });
    score -= 1;
  }

  // ---- répétitions
  const freq = new Map<string, number>();
  for (const w of ws) {
    const k = lc(w);
    if (k.length < 4 || STOP[s].has(k)) continue;
    freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const bookWords = new Set(['phèdre', 'ourika', 'meursault', 'baudelaire', 'holmes', 'jonas', 'winston', 'trevor', 'watson', 'simon', 'thiel', 'racine', 'camus']);
  const reps = [...freq.entries()].filter(([w, n]) => n >= Math.max(4, nWords / 60) && !bookWords.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (reps.length) {
    methode.push({ point: `Répétitions : ${reps.map(([w, n]) => `« ${w} » (${n}×)`).join(', ')}`, conseil: 'Varie avec des synonymes, des pronoms ou des périphrases.', fiche: s === 'fr' ? 'fr-registres-langue' : s === 'en' ? 'en-analysis' : 'c2-gehobener-stil' });
    score -= 1;
  } else if (nWords > 120) forts.push('Le vocabulaire est varié (peu de répétitions).');

  // ---- connecteurs
  const wantConn = task.kind === 'creative' || task.kind === 'roleplay' ? 0 : Math.max(2, Math.round(nWords / 80));
  if (wantConn && conn < wantConn) {
    methode.push({ point: `Peu de connecteurs logiques (${conn} différents)`, conseil: s === 'fr' ? 'Utilise : d’abord, ensuite, cependant, en effet, ainsi, par conséquent, certes… mais.' : s === 'en' ? 'Use: firstly, moreover, however, therefore, for instance, in conclusion.' : 'Verwende: außerdem, jedoch, deshalb, obwohl, einerseits… andererseits.', fiche: fConn });
    score -= 1;
  } else if (wantConn) {
    forts.push(`Le raisonnement est articulé (${conn} connecteurs différents).`);
    score += 1;
  }

  // ---- paragraphes
  const wantParas = task.kind === 'dissertation' ? 5 : task.kind === 'commentaire' ? 4 : task.kind === 'essay' ? 4 : nWords > 180 ? 3 : 1;
  if (paras.length < wantParas) {
    methode.push({ point: `Structure en paragraphes insuffisante (${paras.length} paragraphe${paras.length > 1 ? 's' : ''})`, conseil: task.kind === 'dissertation' || task.kind === 'essay' ? 'Sépare introduction, chaque partie et conclusion par une ligne vide.' : 'Va à la ligne pour chaque nouvelle idée.', fiche: fDiss });
    score -= 1;
  } else if (wantParas > 1) {
    forts.push('Le texte est organisé en paragraphes.');
    score += 1;
  }

  // ---- spécifique au type de devoir
  const first = paras[0] ?? '';
  const last = paras.length > 1 ? paras[paras.length - 1] : '';
  if (task.kind === 'dissertation' || task.kind === 'essay') {
    if (!/\?/.test(first)) {
      methode.push({ point: 'Pas de problématique visible dans l’introduction', conseil: 'Formule une vraie question qui fait apparaître le débat, à la fin de l’introduction.', fiche: fDiss });
      score -= 1;
    } else {
      forts.push('L’introduction pose une question (problématique).');
      score += 1;
    }
    const plan = s === 'fr' ? /\b(d'abord|d’abord|dans un premier temps|nous verrons|puis|ensuite|enfin|dans une première partie)\b/i : s === 'en' ? /\b(first|firstly|this essay will|i will|then|finally)\b/i : /\b(zuerst|zunächst|dann|schließlich|schliesslich|im folgenden)\b/i;
    if (!plan.test(first)) {
      methode.push({ point: 'Le plan n’est pas annoncé', conseil: 'Termine l’introduction par l’annonce des parties (d’abord…, ensuite…, enfin…).', fiche: fDiss });
      score -= 1;
    }
    const concl = s === 'fr' ? /\b(ainsi|en somme|en définitive|pour conclure|en conclusion|finalement|bref)\b/i : s === 'en' ? /\b(in conclusion|to conclude|to sum up|overall|all in all)\b/i : /\b(zusammenfassend|abschließend|abschliessend|insgesamt|fazit)\b/i;
    if (last && !concl.test(last)) {
      methode.push({ point: 'La conclusion n’est pas clairement signalée', conseil: 'Commence le dernier paragraphe par un connecteur de conclusion, réponds nettement à la question et ouvre.', fiche: fDiss });
      score -= 1;
    }
    if (s === 'fr' || task.kind === 'dissertation') {
      if (quotes < 2) {
        contenu.push({ point: 'Peu d’exemples précis (citations)', conseil: 'Chaque argument a besoin d’un exemple précis : une citation courte entre guillemets ou une scène identifiable.', fiche: fDiss });
        score -= 1;
      } else forts.push(`Des exemples précis sont cités (${quotes} citations).`);
    }
  }
  if (task.kind === 'commentaire' || task.kind === 'answer') {
    const procs = countOf(text, s === 'en' ? FIGURES_EN : FIGURES);
    const verbs = countOf(text, s === 'en' ? ANALYSIS_EN : ANALYSIS_FR);
    if (quotes < (task.kind === 'answer' ? 1 : 4)) {
      contenu.push({ point: `Pas assez de citations (${quotes})`, conseil: 'Appuie chaque analyse sur une citation courte, intégrée à ta phrase.', fiche: fCom });
      score -= 1;
    }
    if (procs < (task.kind === 'answer' ? 1 : 3)) {
      contenu.push({ point: 'Peu de procédés nommés', conseil: 'Nomme les procédés (métaphore, anaphore, rythme, champ lexical, focalisation…) puis dis leur effet.', fiche: s === 'en' ? 'en-analysis' : 'fr-fig-analogie' });
      score -= 1;
    } else forts.push(`Des procédés sont nommés (${procs} types différents).`);
    if (verbs < 2 && nWords > 120) {
      methode.push({ point: 'Risque de paraphrase', conseil: s === 'en' ? 'After each quotation, explain the effect: “this suggests…”, “this highlights…”.' : 'Après chaque citation, explique l’effet : « cela souligne… », « ce procédé traduit… ».', fiche: fCom });
      score -= 1;
    }
  }
  if (task.kind === 'creative' || task.kind === 'mystery' || task.kind === 'roleplay') {
    const dialog = /«|“|"|—|–/.test(text);
    if (dialog) forts.push('Le texte fait entendre des voix (dialogue).');
    const openers = new Map<string, number>();
    for (const x of sents) {
      const w = lc(words(x)[0] ?? '');
      openers.set(w, (openers.get(w) ?? 0) + 1);
    }
    const top = [...openers.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && sents.length >= 6 && top[1] / sents.length > 0.35) {
      methode.push({ point: `Beaucoup de phrases commencent par « ${top[0]} »`, conseil: 'Varie les débuts de phrase (complément de temps ou de lieu, participe, subordonnée…).', fiche: fStyle });
      score -= 1;
    }
  }

  // ---- note indicative (sur 6)
  const errRate = nWords ? (langue.length / nWords) * 100 : 0; // erreurs pour 100 mots
  let note = 4.5 + score * 0.35 - Math.min(2, errRate * 0.6);
  if (min && nWords < min * 0.4) note = Math.min(note, 3);
  note = Math.max(1, Math.min(6, Math.round(note * 2) / 2));

  const bilan =
    `**Correction automatique Kléos** (gratuite, sans IA) : elle repère des erreurs fréquentes et vérifie la structure, mais elle ne comprend pas le sens de ton texte — la note est **indicative**. ` +
    (langue.length ? `${langue.length} point${langue.length > 1 ? 's' : ''} de langue à revoir. ` : 'Aucune erreur fréquente repérée (ce qui ne garantit pas un texte sans faute). ') +
    (methode.length + contenu.length ? `${methode.length + contenu.length} conseil${methode.length + contenu.length > 1 ? 's' : ''} de contenu et de méthode.` : 'La structure attendue est respectée.');

  if (!contenu.length) contenu.push({ point: 'Rien de signalé automatiquement', conseil: 'Le correcteur ne peut pas juger la pertinence des idées : relis-toi avec la grille et compare avec l’exemple.', fiche: '' });
  if (!methode.length) methode.push({ point: 'Structure conforme', conseil: 'Paragraphes, connecteurs et longueur sont corrects.', fiche: '' });

  const fixed = langue.some((l) => l.fixable) ? applyFixes(text, langue) : '';
  return {
    note,
    bilan,
    points_forts: forts.slice(0, 5),
    langue: langue.slice(0, 25).map(({ extrait, correction, explication, fiche }) => ({ extrait, correction, explication, fiche })),
    contenu,
    methode,
    version_corrigee: fixed,
    engine: 'mini',
  };
}

// ---------- LanguageTool (option en ligne, gratuite) ----------
const LT_LANG: Record<SubjectId, string> = { fr: 'fr', en: 'en-GB', de: 'de-CH' };

interface LtMatch {
  message: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule?: { id?: string; category?: { id?: string } };
}

/** Convertit la réponse de LanguageTool en points de langue. */
export function fromLanguageTool(text: string, matches: LtMatch[], subject: SubjectId): AiLang[] {
  const fiche: Record<SubjectId, Record<string, string>> = {
    fr: { TYPOS: 'fr-homophones', GRAMMAR: 'fr-accords-pp', PUNCTUATION: 'fr-ponctuation', CONFUSED_WORDS: 'fr-homophones', STYLE: 'fr-registres-langue', TYPOGRAPHY: 'fr-ponctuation' },
    en: { TYPOS: 'en-fauxamis', GRAMMAR: 'en-present', PUNCTUATION: 'en-linking', CONFUSED_WORDS: 'en-fauxamis', STYLE: 'en-analysis' },
    de: { TYPOS: 'nomen', GRAMMAR: 'kasus', PUNCTUATION: 'hs-ns', CASING: 'nomen', CONFUSED_WORDS: 'konnektoren', STYLE: 'c2-gehobener-stil' },
  };
  return matches.slice(0, 40).map((m) => ({
    extrait: text.slice(m.offset, m.offset + m.length),
    correction: m.replacements[0]?.value ?? '(à revoir)',
    explication: m.message,
    fiche: fiche[subject][m.rule?.category?.id ?? ''] ?? '',
  }));
}

/** Vérifie l'orthographe et la grammaire avec le service public de LanguageTool (le texte y est envoyé). */
export async function checkWithLanguageTool(text: string, subject: SubjectId): Promise<AiLang[]> {
  const body = new URLSearchParams({ text: text.slice(0, 18000), language: LT_LANG[subject] });
  const r = await fetch('https://api.languagetool.org/v2/check', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!r.ok) throw new Error(r.status === 429 ? 'Trop de vérifications d’affilée : réessaie dans une minute.' : `LanguageTool ne répond pas (${r.status}).`);
  const j = (await r.json()) as { matches: LtMatch[] };
  return fromLanguageTool(text, j.matches ?? [], subject);
}

/** Fusionne les remarques de LanguageTool avec celles des règles (sans doublons sur le même passage). */
export function mergeLanguage(c: AiCorrection, lt: AiLang[]): AiCorrection {
  const seen = new Set(c.langue.map((l) => lc(l.extrait)));
  const extra = lt.filter((l) => l.extrait.trim() && !seen.has(lc(l.extrait)));
  return {
    ...c,
    langue: [...c.langue, ...extra],
    bilan: c.bilan + (extra.length ? ` LanguageTool a ajouté ${extra.length} remarque${extra.length > 1 ? 's' : ''} d’orthographe ou de grammaire.` : ' LanguageTool n’a rien ajouté.'),
  };
}
