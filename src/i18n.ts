import type { CameraPreset } from './scene/framing'
import type { GiftId } from './scene/giftLayout'

export const languages = [
  { locale: 'en', label: 'EN', name: 'English' },
  { locale: 'zh-CN', label: '简', name: '简体中文' },
  { locale: 'zh-HK', label: '繁', name: '繁體中文' },
] as const

export type Locale = typeof languages[number]['locale']
export const languageKey = 'christmas-wonderland-language'

export interface Copy {
  title: readonly [string, string?]
  subtitle: string
  landscape: { title: string; line: string; proceed: string }
  language: string
  scene: string
  loading: string
  unavailable: string
  recovery: string
  prologue: {
    title: string
    line: string
    start: string
    hint: string
    skip: string
    replay: string
  }
  view: {
    objects: string
    orbit: string
    scroll: string
    pinch: string
    walk: string
    stick: string
    keys: string
    label: string
    reset: string
    immersive: string
    exitImmersive: string
    presets: Record<CameraPreset, string>
  }
  blessing: {
    gifts: Record<GiftId, { title: string; message: string }>
    giftSignoff: string
    guardianTitle: readonly [string, string?]
    arrival: string
    greetings: readonly [string, ...string[]]
    guardianSignoff: string
    close: string
  }
  sound: {
    label: string
    settings: string
    title: string
    music: string
    wind: string
    effects: string
    volume: string
    mute: string
    unmute: string
    resume: string
    retry: string
    loading: string
    blocked: string
    percent: string
  }
}

export const translations: Record<Locale, Copy> = {
  en: {
    title: ['MERRY', 'CHRISTMAS'],
    subtitle: 'A night woven from wonder and light.',
    landscape: { title: 'Turn your screen', line: 'Discover a wider world of wonder', proceed: 'Continue in portrait' },
    language: 'Language',
    scene: 'Interactive view of the Christmas tree',
    loading: 'Preparing the scene…',
    unavailable: 'The 3D scene is unavailable',
    recovery: 'Open this page in a browser with WebGL 2 and hardware acceleration enabled, then reload.',
    prologue: {
      title: 'Christmas Wonderland',
      line: 'Every wonder begins with a little light.',
      start: 'Light the Night',
      hint: 'A little wonder awaits you.',
      skip: 'Skip animation',
      replay: 'Replay prologue',
    },
    view: {
      objects: 'Open a gift or ring a bell',
      orbit: 'Drag to orbit',
      scroll: 'Scroll to zoom',
      pinch: 'Pinch to zoom',
      walk: 'to explore',
      stick: 'Drag the hidden joystick at bottom left to explore',
      keys: 'With the scene focused, use WASD to move, G to open a gift, B to ring a bell, Shift+S to tap the tree topper, Shift+D to greet the guardian when she is present, arrow keys to orbit, plus and minus to zoom, and Home to reset.',
      label: 'Camera views',
      reset: 'Restore the default view',
      immersive: 'Immersive view',
      exitImmersive: 'Exit immersive view',
      presets: { Front: 'Front', Left: 'Left', Back: 'Back', Right: 'Right', Top: 'Top' },
    },
    blessing: {
      gifts: {
        starlight: { title: 'Starlight', message: 'Even the longest night cannot dim a single star.' },
        time: { title: 'Time', message: 'Snow falls softly, as if time has learned to whisper.' },
        journey: { title: 'Journey', message: 'Somewhere beyond the winter sky, a new world awaits.' },
        warmth: { title: 'Warmth', message: 'The world may be cold, but kindness has its own seasons.' },
        dreams: { title: 'Dreams', message: 'Let your dreams grow quietly, like stars before dawn.' },
        memories: { title: 'Memories', message: 'One day, even this ordinary night may become a precious memory.' },
        courage: { title: 'Courage', message: 'You need not see the whole road to take the next step.' },
        wonder: { title: 'Wonder', message: 'Perhaps magic is simply the courage to see beauty in ordinary things.' },
      },
      giftSignoff: 'A little gift for you',
      guardianTitle: ['A SECRET', 'CHRISTMAS MESSAGE'],
      arrival: 'Where snow and starlight meet, a little dragon keeps watch.',
      greetings: ['The night is kind tonight.', 'A little magic, just for you.', 'Stay a while, and watch the snow.'],
      guardianSignoff: 'A little magic, from your Christmas guardian.',
      close: 'Close blessing',
    },
    sound: {
      label: 'Sound', settings: 'Sound settings', title: 'Winter soundscape',
      music: 'Background music', wind: 'Winter wind', effects: 'Interaction sounds',
      volume: 'Master volume', mute: 'Mute all', unmute: 'Unmute',
      resume: 'Resume ambience', retry: 'Retry sound',
      loading: 'Starting ambience…', blocked: 'Ambience couldn’t play.', percent: '{value} percent',
    },
  },
  'zh-CN': {
    title: ['圣诞快乐'],
    subtitle: '一个由光与奇迹织成的夜晚。',
    landscape: { title: '横过屏幕', line: '发现更完整的冬日奇境', proceed: '继续竖屏体验' },
    language: '语言',
    scene: '可交互的圣诞树场景',
    loading: '正在准备场景…',
    unavailable: '暂时无法显示 3D 场景',
    recovery: '请使用支持 WebGL 2 的浏览器，开启硬件加速后重新加载。',
    prologue: {
      title: '圣诞奇境',
      line: '每一场奇迹，都始于一束微光。',
      start: '点亮冬夜',
      hint: '一场小小的奇遇，正等着你。',
      skip: '跳过动画',
      replay: '重播序幕',
    },
    view: {
      objects: '打开礼物，或敲响铃铛',
      orbit: '拖动旋转',
      scroll: '滚轮缩放',
      pinch: '双指缩放',
      walk: '自由移动',
      stick: '拖动左下方的隐藏摇杆，自由探索',
      keys: '聚焦场景后，按 WASD 移动，G 打开礼物，B 敲响铃铛，Shift+S 轻点树顶星，Shift+D 向已出现的守护精灵问好。方向键旋转，＋与－缩放，Home 恢复默认视角。',
      label: '镜头视角',
      reset: '恢复默认视角',
      immersive: '沉浸观赏模式',
      exitImmersive: '退出沉浸观赏模式',
      presets: { Front: '正面', Left: '左侧', Back: '背面', Right: '右侧', Top: '俯视' },
    },
    blessing: {
      gifts: {
        starlight: { title: '星光', message: '再漫长的夜\n也无法熄灭一颗星' },
        time: { title: '时光', message: '雪轻轻落下\n仿佛时光学会了低语' },
        journey: { title: '远方', message: '在冬日天空的彼端\n有一个新的世界正等待着你' },
        warmth: { title: '温暖', message: '世界或许寒冷\n但温柔自有它的四季' },
        dreams: { title: '梦想', message: '让梦想静静生长\n如黎明前的星辰' },
        memories: { title: '记忆', message: '终有一天，就连这个平凡的夜晚\n也会成为珍贵的回忆' },
        courage: { title: '勇气', message: '不必望尽前路\n亦可迈出下一步' },
        wonder: { title: '奇迹', message: '或许魔法，不过是\n敢于在平凡中看见美的勇气' },
      },
      giftSignoff: '送你一份小小的礼物',
      guardianTitle: ['圣诞密语'],
      arrival: '在雪与星光相遇之处，一只小龙正静静守望',
      greetings: ['今夜很温柔', '这一点小魔法，只为你而来', '不妨多停留一会儿，看看雪'],
      guardianSignoff: '一点魔法，来自你的圣诞守护精灵',
      close: '关闭祝福',
    },
    sound: {
      label: '声音', settings: '声音设置', title: '冬夜声景',
      music: '背景音乐', wind: '冬夜风声', effects: '交互音效',
      volume: '总音量', mute: '一键静音', unmute: '取消静音',
      resume: '恢复环境声', retry: '重试播放',
      loading: '正在启动环境声…', blocked: '暂时无法播放环境声。', percent: '百分之{value}',
    },
  },
  'zh-HK': {
    title: ['聖誕快樂'],
    subtitle: '一個由微光與奇蹟交織而成的夜晚。',
    landscape: { title: '打橫部手機', line: '一齊探索冬日奇境', proceed: '繼續直屏體驗' },
    language: '語言',
    scene: '可互動的聖誕樹場景',
    loading: '正在準備場景…',
    unavailable: '暫時無法顯示 3D 場景',
    recovery: '請使用支援 WebGL 2 的瀏覽器，開啟硬體加速後重新載入。',
    prologue: {
      title: '聖誕奇境',
      line: '每一場奇蹟，皆始於一點微光。',
      start: '點亮冬夜',
      hint: '有一場小小的奇遇，等緊你。',
      skip: '略過動畫',
      replay: '重播序幕',
    },
    view: {
      objects: '拆開禮物，或敲響鈴鐺',
      orbit: '拖曳旋轉',
      scroll: '滾輪縮放',
      pinch: '雙指縮放',
      walk: '自由移動',
      stick: '拖動左下角嘅隱藏搖桿，四圍探索',
      keys: '將焦點移至場景後，按 WASD 移動，G 拆開禮物，B 敲響鈴鐺，Shift+S 輕點樹頂星，Shift+D 向已現身的守護精靈問好。方向鍵旋轉，＋與－縮放，Home 重設視角。',
      label: '鏡頭視角',
      reset: '重設視角',
      immersive: '沉浸觀賞模式',
      exitImmersive: '退出沉浸觀賞模式',
      presets: { Front: '正面', Left: '左側', Back: '背面', Right: '右側', Top: '俯視' },
    },
    blessing: {
      gifts: {
        starlight: { title: '星光', message: '再漫長的夜\n也掩不住一點星光' },
        time: { title: '時光', message: '雪靜靜飄落\n彷彿連光陰也放輕了聲音' },
        journey: { title: '遠方', message: '冬日天際的彼端\n尚有一個未曾相遇的世界' },
        warmth: { title: '溫暖', message: '人間縱有寒意\n溫柔自有四季' },
        dreams: { title: '夢想', message: '讓夢想悄悄生長\n恰似破曉前的星光' },
        memories: { title: '回憶', message: '也許有朝一日，這個尋常夜晚\n亦會成為心底珍藏的回憶' },
        courage: { title: '勇氣', message: '前路未必看得分明\n卻無妨先踏出一步' },
        wonder: { title: '奇蹟', message: '或許所謂魔法，就是\n仍有勇氣在平凡之中看見美好' },
      },
      giftSignoff: '送你一份小小的禮物',
      guardianTitle: ['聖誕密語'],
      arrival: '雪與星光相遇之處，\n有一隻小龍，靜靜守候',
      greetings: ['你好呀！', '聖誕快樂呀！', '今晚好溫柔呢', '送你一點小魔法呀！', '留多陣啦，一齊睇雪', '旅人，你好呀！'],
      guardianSignoff: '一點小小的魔法，送給今夜的你',
      close: '關閉祝福',
    },
    sound: {
      label: '聲音', settings: '聲音設定', title: '冬夜聲景',
      music: '背景音樂', wind: '冬夜風聲', effects: '互動音效',
      volume: '總音量', mute: '一鍵靜音', unmute: '取消靜音',
      resume: '恢復環境音', retry: '重試播放',
      loading: '正在啟動環境音…', blocked: '暫時無法播放環境音。', percent: '百分之{value}',
    },
  },
}

export function detectLocale(preferred: readonly string[]): Locale {
  for (const language of preferred) {
    const [base, ...tags] = language.toLowerCase().split('-')
    if (base === 'en') return 'en'
    if (base === 'yue') return tags.includes('hans') ? 'zh-CN' : 'zh-HK'
    if (base !== 'zh') continue
    if (tags.includes('hant')) return 'zh-HK'
    if (tags.includes('hans')) return 'zh-CN'
    return tags.some((tag) => ['tw', 'hk', 'mo'].includes(tag)) ? 'zh-HK' : 'zh-CN'
  }
  return 'en'
}

export function readLocale(storage?: Pick<Storage, 'getItem'>, preferred = globalThis.navigator?.languages ?? []): Locale {
  try {
    const saved = (storage ?? globalThis.localStorage)?.getItem(languageKey)
    if (saved === 'zh-TW') return 'zh-HK'
    const match = languages.find(({ locale }) => saved === locale)
    if (match) return match.locale
  } catch {
    // The browser may block storage for this page.
  }
  return detectLocale(preferred)
}

export function writeLocale(locale: Locale, storage?: Pick<Storage, 'setItem'>) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(languageKey, locale)
  } catch {
    // The in-memory selection remains available.
  }
}
