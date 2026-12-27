import { getChordById } from './chords';
import { getScaleById } from './scales';
import { isTierUnlocked } from './proficiency';
import { mod12, spellChordNotes } from './notes';
import type { ChordId, ProficiencyLevel, RootSpec, ScaleId } from './types';

export interface ChordTheoryGuide {
  id: ChordId;
  plainTitle: string;
  formulaJianpu: string;
  mood: string;
  summary: string;
  usage: string;
  contrastIds: readonly ChordId[];
}

export interface ScaleTheoryGuide {
  id: ScaleId;
  plainTitle: string;
  formulaJianpu: string;
  mood: string;
  summary: string;
  usage: string;
  characteristicNoteTip: string;
  contrastIds: readonly ScaleId[];
}

export type ConceptKey =
  | 'root-degree'
  | 'inversion'
  | 'caged'
  | '3nps'
  | 'b-string-shift'
  | 'enharmonic'
  | 'diatonic';

export interface ConceptGlossaryItem {
  key: ConceptKey;
  title: string;
  shortDesc: string;
  detail: string;
}

export const CHORD_THEORY_GUIDES: Record<ChordId, ChordTheoryGuide> = {
  maj: {
    id: 'maj',
    plainTitle: '大三和弦（Major）',
    formulaJianpu: '1 - 3 - 5',
    mood: '明亮 · 稳定',
    summary: '吉他最基础的和弦，由根音、大三度与纯五度构成；记号通常直接写根音字母（如 C、G）。',
    usage: '流行、民谣、摇滚的主干和弦，适合建立清晰明朗的和声中心。',
    contrastIds: ['maj', 'min', 'dim', 'aug'],
  },
  min: {
    id: 'min',
    plainTitle: '小三和弦（m = minor）',
    formulaJianpu: '1 - b3 - 5',
    mood: '柔和 · 忧郁',
    summary: '在大三和弦的基础上把 3 音降半音（如 C→Cm：E 变成 Eb），情绪立刻从明亮转向内敛。',
    usage: '抒情歌曲、小调进行（如 Am - F - C - G）的核心骨架。',
    contrastIds: ['maj', 'min', 'dim', 'aug'],
  },
  '5': {
    id: '5',
    plainTitle: '强力和弦（5 = Power Chord）',
    formulaJianpu: '1 - 5',
    mood: '厚重 · 有力',
    summary: '去掉了决定明暗的 3 音，只保留根音与纯五度，音色干净直接、不挑大小调。',
    usage: '电吉他摇滚/朋克失真节奏最常用的移动手型，只需按两到三根弦。',
    contrastIds: ['5', 'maj', 'min', 'sus4'],
  },
  sus2: {
    id: 'sus2',
    plainTitle: '挂二和弦（sus2 = suspended 2nd）',
    formulaJianpu: '1 - 2 - 5',
    mood: '开阔 · 悬浮',
    summary: '用 2 音取代了 3 音，去掉明确大小调色彩，产生轻盈、呼吸感强的“悬空”效果。',
    usage: '民谣分解伴奏、前奏或给大三和弦做交替装饰（如 D → Dsus2）。',
    contrastIds: ['maj', 'sus2', 'sus4', 'add9'],
  },
  sus4: {
    id: 'sus4',
    plainTitle: '挂四和弦（sus4 = suspended 4th）',
    formulaJianpu: '1 - 4 - 5',
    mood: '期待 · 蓄力',
    summary: '用 4 音取代 3 音，带有想回落到 3 音的推进张力，常接回同名大三和弦释放。',
    usage: '常见套路：Dsus4 → D、Asus4 → A，能立刻让扫弦更有层次。',
    contrastIds: ['maj', 'sus2', 'sus4', 'add9'],
  },
  add9: {
    id: 'add9',
    plainTitle: '加九和弦（add9）',
    formulaJianpu: '1 - 3 - 5 - 2(9)',
    mood: '清新 · 闪亮',
    summary: '保留完整大三和弦，再额外加上一个 2 音（高八度称 9 音），不加七度音。',
    usage: '经典开放和弦 Cadd9（如 G - Cadd9），是现代流行与指弹高频色彩和弦。',
    contrastIds: ['maj', 'add9', 'maj7', 'sus2'],
  },
  maj7: {
    id: 'maj7',
    plainTitle: '大七和弦（maj7 = major 7th）',
    formulaJianpu: '1 - 3 - 5 - 7',
    mood: '梦幻 · 温暖',
    summary: '在大三和弦上叠加一个大七度音（比根音低半音），听感温柔高级、富有城市感。',
    usage: 'City Pop、爵士抒情、Lo-Fi 与现代民谣常用（如 Cmaj7 - Fmaj7）。',
    contrastIds: ['maj', 'maj7', '7', 'm7'],
  },
  m7: {
    id: 'm7',
    plainTitle: '小七和弦（m7 = minor 7th）',
    formulaJianpu: '1 - b3 - 5 - b7',
    mood: '松弛 · 爵士',
    summary: '在小三和弦上叠加一个小七度音，柔化了纯小三和弦的悲伤感，显得顺滑且都市化。',
    usage: 'Funk 切音、R&B 与爵士 ii-V-I 进行的常客（如 Dm7 - G7 - Cmaj7）。',
    contrastIds: ['min', 'm7', '7', 'm7b5'],
  },
  '7': {
    id: '7',
    plainTitle: '属七和弦（7 = Dominant 7th）',
    formulaJianpu: '1 - 3 - 5 - b7',
    mood: '推进 · 布鲁斯',
    summary: '大三和弦叠加小七度，3 音与 b7 音形成紧张的“三全音”，强烈推动乐句解决到主和弦。',
    usage: '布鲁斯 12 小节全部核心和弦，以及 G7 → C 这类终止进行。',
    contrastIds: ['maj7', '7', 'm7', 'dim7'],
  },
  dim: {
    id: 'dim',
    plainTitle: '减三和弦（dim = diminished）',
    formulaJianpu: '1 - b3 - b5',
    mood: '紧张 · 悬疑',
    summary: '在小三和弦（1-b3-5）基础上再把 5 音降半音。例如 Bdim = B-D-F，是 C 大调第 7 级自然和弦。',
    usage: '极少单独收尾，常作为过渡和弦连接前后两个稳定和弦，制造戏剧性收紧感。',
    contrastIds: ['maj', 'min', 'dim', 'aug'],
  },
  aug: {
    id: 'aug',
    plainTitle: '增三和弦（aug = augmented）',
    formulaJianpu: '1 - 3 - #5',
    mood: '迷幻 · 上扬',
    summary: '在大三和弦（1-3-5）基础上把 5 音升半音，三个音间距完全等宽（各隔 4 个半音），悬而未决。',
    usage: '常用作半音上行过渡（如 C → Caug → F），或爵士/配乐中制造奇幻不安感。',
    contrastIds: ['maj', 'min', 'dim', 'aug'],
  },
  m7b5: {
    id: 'm7b5',
    plainTitle: '半减七和弦（m7b5 / ø7）',
    formulaJianpu: '1 - b3 - b5 - b7',
    mood: '阴郁 · 过渡',
    summary: '即减三和弦再加上小七度（可理解为把 m7 的 5 音降半音），常见如 Bm7b5。',
    usage: '小调 ii-V-i 进行的灵魂起点（如 Bm7b5 → E7 → Am）。',
    contrastIds: ['m7', 'm7b5', 'dim', 'dim7'],
  },
  dim7: {
    id: 'dim7',
    plainTitle: '减七和弦（dim7 / °7）',
    formulaJianpu: '1 - b3 - b5 - bb7',
    mood: '戏剧 · 极度紧张',
    summary: '在减三和弦上再叠一个小三度（共 4 个等距小三度），记号 bb7 代表重降七度（实际音高同 6 度）。',
    usage: '经典电影配乐、金属新古典、爵士经过和弦，常向高半音的目标和弦强力解决。',
    contrastIds: ['dim', 'm7b5', 'dim7', '7'],
  },
  mMaj7: {
    id: 'mMaj7',
    plainTitle: '小大七和弦（m(maj7)）',
    formulaJianpu: '1 - b3 - 5 - 7',
    mood: '悬疑 · 电影感',
    summary: '小三和弦叠加大七度，底部阴郁、顶部尖锐明亮，是和声小调与旋律小调的标志性 1 级色彩和弦。',
    usage: '悬疑配乐、爵士小调结尾或半音下行线条（如 Am → Am(maj7) → Am7）。',
    contrastIds: ['min', 'm7', 'mMaj7', 'maj7'],
  },
  'maj7#5': {
    id: 'maj7#5',
    plainTitle: '增大七和弦（maj7#5）',
    formulaJianpu: '1 - 3 - #5 - 7',
    mood: '奇幻 · 漂浮',
    summary: '大七和弦把 5 音升半音，既有大七度的温暖又有增三和弦的悬空拉扯感，常出现在和声/旋律小调 3 级。',
    usage: '现代爵士、融合乐与电影配乐中的梦幻过渡和弦（如 Cmaj7#5）。',
    contrastIds: ['aug', 'maj7', 'maj7#5', 'mMaj7'],
  },
};

export const SCALE_THEORY_GUIDES: Record<ScaleId, ScaleTheoryGuide> = {
  major: {
    id: 'major',
    plainTitle: '自然大调（Major / Ionian）',
    formulaJianpu: '1 - 2 - 3 - 4 - 5 - 6 - 7',
    mood: '明亮 · 完整',
    summary: '最基础的七声音阶，所有度数与简谱“1 2 3 4 5 6 7”完全一一对应，其余调式都以它为参照系。',
    usage: '流行旋律写作、理解指板音程与和弦级数的总起点。',
    characteristicNoteTip: '3（大三度）与 7（导音）最能体现明亮感。',
    contrastIds: ['major', 'major-pentatonic', 'minor', 'lydian'],
  },
  minor: {
    id: 'minor',
    plainTitle: '自然小调（Natural Minor / Aeolian）',
    formulaJianpu: '1 - 2 - b3 - 4 - 5 - b6 - b7',
    mood: '抒情 · 忧伤',
    summary: '相对自然大调降了 3、6、7 三个音，音程排列与关系大调（如 C 大调与 A 小调）共用同一组音。',
    usage: '绝大多数抒情摇滚、流行小调与民谣即兴的基础。',
    characteristicNoteTip: 'b6 是区分它与 Dorian 调式的关键色彩音。',
    contrastIds: ['major', 'minor', 'minor-pentatonic', 'harmonic-minor'],
  },
  'major-pentatonic': {
    id: 'major-pentatonic',
    plainTitle: '大调五声音阶',
    formulaJianpu: '1 - 2 - 3 - 5 - 6',
    mood: '清澈 · 好听',
    summary: '从自然大调中去掉了容易产生冲突的 4 和 7 音，只剩 5 个最和谐的音，怎么弹都不容易跑味。',
    usage: '乡村、流行、民谣、中国风旋律与入门即兴首选。',
    characteristicNoteTip: '聚焦 3（大三度）和 6，能瞬间营造阳光开阔感。',
    contrastIds: ['major', 'major-pentatonic', 'minor-pentatonic'],
  },
  'minor-pentatonic': {
    id: 'minor-pentatonic',
    plainTitle: '小调五声音阶',
    formulaJianpu: '1 - b3 - 4 - 5 - b7',
    mood: '硬朗 · 摇滚',
    summary: '吉他手使用频率最高的“万能即兴音阶”，从自然小调去掉 2 和 b6，指型极易记忆与推弦。',
    usage: '摇滚、布鲁斯、流行 Solo 的绝对主力。',
    characteristicNoteTip: 'b3 与 b7 配合推弦最有味道。',
    contrastIds: ['minor', 'minor-pentatonic', 'minor-blues', 'dorian'],
  },
  'minor-blues': {
    id: 'minor-blues',
    plainTitle: '小调布鲁斯音阶',
    formulaJianpu: '1 - b3 - 4 - b5 - 5 - b7',
    mood: '粗犷 · 摇摆',
    summary: '在小调五声音阶里多塞进一颗“蓝调音 b5”，形成经典的半音经过（4 - b5 - 5）。',
    usage: '布鲁斯、摇滚、Funk 乐句点缀，b5 音适合快速滑过或推弦。',
    characteristicNoteTip: 'b5（蓝调音）不宜久停，快速连接 4 或 5 音最地道。',
    contrastIds: ['minor-pentatonic', 'minor-blues', 'minor'],
  },
  dorian: {
    id: 'dorian',
    plainTitle: 'Dorian 调式（小调色彩）',
    formulaJianpu: '1 - 2 - b3 - 4 - 5 - 6 - b7',
    mood: '酷爽 · 律动',
    summary: '相对自然小调只把 b6 升高半音变成大六度（6），既保留小调根基又显得更时髦、不沉重。',
    usage: 'Funk、Fusion、Santana 式拉丁摇滚与爵士小和弦即兴。',
    characteristicNoteTip: '大六度（6）是 Dorian 灵魂音，务必在 m7 和弦上多强调它。',
    contrastIds: ['minor', 'dorian', 'phrygian', 'melodic-minor'],
  },
  phrygian: {
    id: 'phrygian',
    plainTitle: 'Phrygian 调式（小调色彩）',
    formulaJianpu: '1 - b2 - b3 - 4 - 5 - b6 - b7',
    mood: '异域 · 暗黑',
    summary: '相对自然小调把 2 音降半音变成 b2，开头的半音跨步带出浓郁西班牙弗拉门戈与暗黑金属味。',
    usage: '重金属 Riff、弗拉门戈与电影悬疑配乐。',
    characteristicNoteTip: '小二度（b2）贴着根音来回摩擦最有辨识度。',
    contrastIds: ['minor', 'phrygian', 'locrian'],
  },
  lydian: {
    id: 'lydian',
    plainTitle: 'Lydian 调式（大调色彩）',
    formulaJianpu: '1 - 2 - 3 - #4 - 5 - 6 - 7',
    mood: '空灵 · 科幻',
    summary: '相对自然大调把 4 音升高半音变成 #4，去除了大调里最常见的半音束缚，音色明亮飘逸。',
    usage: '电影奇幻配乐、Steve Vai/Joe Satriani 器乐摇滚与 maj7 伴奏。',
    characteristicNoteTip: '增四度（#4）是点睛之笔，带来升空般的悬浮感。',
    contrastIds: ['major', 'lydian', 'mixolydian'],
  },
  mixolydian: {
    id: 'mixolydian',
    plainTitle: 'Mixolydian 调式（大调色彩）',
    formulaJianpu: '1 - 2 - 3 - 4 - 5 - 6 - b7',
    mood: '洒脱 · 复古',
    summary: '相对自然大调把 7 音降半音变成 b7，听感明亮中带点不羁的布鲁斯/摇滚味道。',
    usage: '经典摇滚、布鲁斯大调、乡村与属七和弦（7）上的首选音阶。',
    characteristicNoteTip: 'b7 是它与属七和弦完美贴合的关键音。',
    contrastIds: ['major', 'mixolydian', 'lydian'],
  },
  locrian: {
    id: 'locrian',
    plainTitle: 'Locrian 调式（减调色彩）',
    formulaJianpu: '1 - b2 - b3 - 4 - b5 - b6 - b7',
    mood: '不稳定 · 尖锐',
    summary: '七大教会调式中最不稳定的一种，既降了 2 又降了 5（包含减五度），几乎没有传统稳定感。',
    usage: '爵士半减七和弦（m7b5）即兴与极端金属压迫感乐句。',
    characteristicNoteTip: 'b2 与 b5 共同构成了它标志性的不稳定色彩。',
    contrastIds: ['phrygian', 'locrian', 'minor'],
  },
  'harmonic-minor': {
    id: 'harmonic-minor',
    plainTitle: '和声小调（Harmonic Minor）',
    formulaJianpu: '1 - 2 - b3 - 4 - 5 - b6 - 7',
    mood: '古典 · 戏剧',
    summary: '相对自然小调把 b7 升高半音成大七度（7），形成标志性的“b6 到 7”增二度跨度。',
    usage: '新古典金属速弹、古典小调终止式与中东/东欧风味旋律。',
    characteristicNoteTip: '导音 7 强烈倾向回归根音 1，与 b6 组合辨识度极高。',
    contrastIds: ['minor', 'harmonic-minor', 'melodic-minor'],
  },
  'melodic-minor': {
    id: 'melodic-minor',
    plainTitle: '旋律小调（Melodic Minor / Jazz Minor）',
    formulaJianpu: '1 - 2 - b3 - 4 - 5 - 6 - 7',
    mood: '神秘 · 现代爵士',
    summary: '现代爵士与吉他语境下，可记作“把自然大调的 3 音降半音成 b3”（或自然小调升 6 升 7）。',
    usage: '现代爵士即兴、Fusion 与小大七和弦（mMaj7）色彩构建。',
    characteristicNoteTip: '同时拥有小调 b3 与明亮的 6、7 音，张力非常独特。',
    contrastIds: ['major', 'dorian', 'harmonic-minor', 'melodic-minor'],
  },
};

export const CONCEPT_GLOSSARY: Record<ConceptKey, ConceptGlossaryItem> = {
  'root-degree': {
    key: 'root-degree',
    title: '根音 R 与简谱 1',
    shortDesc: 'R（Root）就是简谱里的 1（主音/根音）',
    detail: '无论是 C 大调还是 F# 小调，当前调性/和弦的起点音在国际记号中都写作 R，在简谱视角下等价于 1。其余度数如 b3（降三度/小三度）直接与简谱一致。',
  },
  inversion: {
    key: 'inversion',
    title: '原位与转位（Inversion）',
    shortDesc: '决定和弦最低音是根音、3 音还是 5 音',
    detail: '原位指最低音是根音（如 C-E-G）。第一转位把 3 音放最低（E-G-C），第二转位把 5 音放最低（G-C-E）。转位能大幅缩短换和弦的手指移动距离。',
  },
  caged: {
    key: 'caged',
    title: 'CAGED 五把位体系',
    shortDesc: '用 5 个开放和弦形状串联整根指板',
    detail: '吉他上 C、A、G、E、D 五个开放和弦手型可以平移成 5 个互相衔接的把位盒，帮你把“某调音阶”和“和弦骨架”绑在一起记忆，而不是死背散乱圆点。',
  },
  '3nps': {
    key: '3nps',
    title: '3NPS（每弦三音）',
    shortDesc: 'Three Notes Per String：每根弦固定弹 3 个音',
    detail: '专门为七声音阶设计的横向爬坡指型，交替拨弦与连复段非常规整，是摇滚/金属速弹手的核心武器。五声音阶只有 5 音，会自动切换为 2NPS（每弦两音）。',
  },
  'b-string-shift': {
    key: 'b-string-shift',
    title: '跨 3 弦–2 弦（B 弦）+1 品偏移',
    shortDesc: '标准调弦里只有 3→2 弦相差大三度（其余都是纯四度）',
    detail: '标准调弦 E-A-D-G-B-E 中，6→5、5→4、4→3、2→1 弦之间都相隔 5 个半音（纯四度），唯独 3 弦(G)→2 弦(B) 只相隔 4 个半音（大三度）。因此只要音程跨越 3–2 弦，指板形状就要向高把位多挪 +1 品。',
  },
  enharmonic: {
    key: 'enharmonic',
    title: '升号调 / 降号调（等音规范）',
    shortDesc: '同一个琴品按调性写作升号（A#）或降号（Bb）',
    detail: '比如 F 大调里音阶字母必须 C-D-E-F-G-A-B 各出现一次，因此必须写作 Bb 而非 A#。FretForge 会按乐理规则自动切换，避免记错谱面。',
  },
  diatonic: {
    key: 'diatonic',
    title: '调内顺阶和弦与级数（Diatonic Chords）',
    shortDesc: '只用当前调内的 7 个音，从每个音阶音出发隔一个音叠三度构成的和弦家族',
    detail: '例如 C 大调只有 C-D-E-F-G-A-B。从 2 级 D 出发隔音叠出的是 D-F-A，因 D→F 为小三度，所以 2 级必然是 Dm（小三）而非 D（含调外音 F#）。罗马数字大写代表大三/增，小写代表小三/减；T/SD/D 分别代表主、下属、属功能。',
  },
};

export function getChordTheoryGuide(id: ChordId): ChordTheoryGuide {
  return CHORD_THEORY_GUIDES[id];
}

export function getScaleTheoryGuide(id: ScaleId): ScaleTheoryGuide {
  return SCALE_THEORY_GUIDES[id];
}

const FALLBACK_CHORD_CONTRAST_POOL: readonly ChordId[] = ['maj', 'min', '5', 'sus4', 'maj7', 'm7', '7'];
const FALLBACK_SCALE_CONTRAST_POOL: readonly ScaleId[] = [
  'major',
  'minor',
  'major-pentatonic',
  'minor-pentatonic',
  'minor-blues',
];

/**
 * 获取当前能力档位下允许展示的同根音和弦对比列表（严格过滤超纲和弦并补齐至少 3 项）。
 */
export function getContrastChordIdsForTier(
  chordId: ChordId,
  tier: ProficiencyLevel,
): ChordId[] {
  const result: ChordId[] = [];
  const pushIfUnlocked = (cid: ChordId) => {
    if (result.includes(cid)) return;
    if (isTierUnlocked(getChordById(cid).tier, tier)) {
      result.push(cid);
    }
  };

  for (const cid of CHORD_THEORY_GUIDES[chordId].contrastIds) {
    pushIfUnlocked(cid);
  }
  pushIfUnlocked(chordId);

  if (result.length < 3) {
    for (const cid of FALLBACK_CHORD_CONTRAST_POOL) {
      pushIfUnlocked(cid);
      if (result.length >= 3) break;
    }
  }
  return result;
}

/**
 * 获取当前能力档位下允许展示的同根音音阶对比列表（严格过滤超纲音阶并补齐至少 3 项）。
 */
export function getContrastScaleIdsForTier(
  scaleId: ScaleId,
  tier: ProficiencyLevel,
): ScaleId[] {
  const result: ScaleId[] = [];
  const pushIfUnlocked = (sid: ScaleId) => {
    if (result.includes(sid)) return;
    if (isTierUnlocked(getScaleById(sid).tier, tier)) {
      result.push(sid);
    }
  };

  for (const sid of SCALE_THEORY_GUIDES[scaleId].contrastIds) {
    pushIfUnlocked(sid);
  }
  pushIfUnlocked(scaleId);

  if (result.length < 3) {
    for (const sid of FALLBACK_SCALE_CONTRAST_POOL) {
      pushIfUnlocked(sid);
      if (result.length >= 3) break;
    }
  }
  return result;
}

/**
 * 对比同一根音下两个和弦的构成差异，输出中文半音变化说明（如“3 音降半音：E → Eb”）。
 */
export function describeChordContrastDiff(
  rootSpec: RootSpec,
  fromChordId: ChordId,
  toChordId: ChordId,
): string[] {
  if (fromChordId === toChordId) return ['与当前和弦完全相同'];
  const fromDef = getChordById(fromChordId);
  const toDef = getChordById(toChordId);
  const fromSpelling = spellChordNotes(rootSpec, fromDef);
  const toSpelling = spellChordNotes(rootSpec, toDef);

  const byStep = (def: typeof fromDef, spell: Map<number, string>) => {
    const m = new Map<number, { interval: number; deg: string; note: string }>();
    for (let i = 0; i < def.intervals.length; i++) {
      const iv = def.intervals[i];
      const step = def.letterSteps[i];
      const note = spell.get(mod12(rootSpec.pitchClass + iv)) ?? '';
      m.set(step, { interval: iv, deg: def.degreeLabels[i], note });
    }
    return m;
  };

  const fMap = byStep(fromDef, fromSpelling);
  const tMap = byStep(toDef, toSpelling);
  const allSteps = Array.from(new Set([...fMap.keys(), ...tMap.keys()])).sort((a, b) => a - b);
  const stepName: Record<number, string> = {
    0: '根音',
    1: '2/9 音',
    2: '3 音',
    3: '4 音',
    4: '5 音',
    5: '6 音',
    6: '7 音',
  };

  const diffs: string[] = [];
  for (const step of allSteps) {
    const a = fMap.get(step);
    const b = tMap.get(step);
    const label = stepName[step] ?? `${step + 1} 音`;
    if (a && !b) {
      diffs.push(`去掉${label}（${a.note}）`);
    } else if (!a && b) {
      diffs.push(`加入${label}（${b.deg} / ${b.note}）`);
    } else if (a && b && a.interval !== b.interval) {
      const delta = b.interval - a.interval;
      const dir =
        delta === -1
          ? '降半音'
          : delta === -2
            ? '降全音'
            : delta === 1
              ? '升半音'
              : delta === 2
                ? '升全音'
                : `${delta > 0 ? '+' : ''}${delta} 半音`;
      diffs.push(`${label}${dir}：${a.note} → ${b.note}`);
    }
  }

  return diffs.length > 0 ? diffs : ['组成音相同，排列不同'];
}

export interface FretboardLegendItem {
  id: 'root' | 'third' | 'fifth' | 'seventh' | 'extension' | 'characteristic' | 'chord';
  label: string;
  shortTitle: string;
  detail: string;
  example: string;
}

export const FRETBOARD_LEGEND_ITEMS: readonly FretboardLegendItem[] = [
  {
    id: 'root',
    label: '根音 (R / 简谱 1)',
    shortTitle: '根音（Root / 简谱 1）',
    detail: '音阶与和弦的起点和听觉中心，决定了调名或和弦名。旋律与和声回到根音时最稳定。',
    example: '例：C 大调的 C、Am 和弦的 A。',
  },
  {
    id: 'third',
    label: '三度 (3/b3)',
    shortTitle: '三度音（情绪开关）',
    detail: '决定和弦与音阶“明亮还是忧郁”的关键音。大三度（3）明亮开朗，小三度（b3）柔和内敛。',
    example: '例：C(E=3) 明亮，Cm(Eb=b3) 忧郁。',
  },
  {
    id: 'fifth',
    label: '五度 (5/b5)',
    shortTitle: '五度音（和声骨架）',
    detail: '负责提供稳定感与厚度。纯五度（5）极稳固；减五度（b5）则会制造布鲁斯与减和弦的紧张张力。',
    example: '例：摇滚强力和弦 C5 只由 1+5 构成。',
  },
  {
    id: 'seventh',
    label: '七度 (7/b7)',
    shortTitle: '七度音（色彩与推进）',
    detail: '叠加在基础三和弦之上增加现代感或推进力。大七度（7）温暖梦幻，小七度（b7）带爵士律动与解决倾向。',
    example: '例：Cmaj7 温柔，G7 强烈想回 C。',
  },
  {
    id: 'extension',
    label: '经过/延伸音',
    shortTitle: '经过音 / 延伸音',
    detail: '不在基础三和弦骨架（1-3-5）内的 2 / 4 / 6 度（高八度称 9 / 11 / 13 度）。用于顺滑串联骨干音，或给和弦增添悬浮、清新色彩。',
    example: '例：Cadd9 多加的 D、Dsus4 的 G。',
  },
  {
    id: 'characteristic',
    label: '特征音',
    shortTitle: '调式特征音（黄圈）',
    detail: '最能代表当前音阶或教会调式“独特风味”的标志性音符。即兴或练习时多落脚在这些音上，能立刻弹出该调式的味道。',
    example: '例：Dorian 的 6、Lydian 的 #4、布鲁斯的 b5。',
  },
  {
    id: 'chord',
    label: '和弦内音',
    shortTitle: '和弦组成音（高亮白圈）',
    detail: '开启「和弦叠加」后，指板会自动淡化其余音阶音，并以高亮白圈聚焦当前和弦的实际按弦位置；弦枕处标 × 的弦静音不弹。',
    example: '例：开放 C 和弦只需按住 5、4、2 弦并弹响 1-5 弦。',
  },
];
