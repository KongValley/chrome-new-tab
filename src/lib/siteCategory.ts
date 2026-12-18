import type { QuickLink } from '../types';
import { getDomain } from './utils';

interface Rule { category: string; domains: readonly string[]; title: RegExp; }

const RULES: readonly Rule[] = [
  { category: '开发', domains: ['github.com', 'gitlab.com', 'gitee.com', 'stackoverflow.com', 'csdn.net', 'cnblogs.com', 'juejin.cn', 'segmentfault.com',
      'oschina.net', 'developer.mozilla.org', 'npmjs.com', 'docker.com', 'vercel.com', 'netlify.com', 'cloudflare.com', 'aws.amazon.com',
      'cloud.google.com', 'aliyun.com', 'cloud.tencent.com', 'python.org', 'react.dev'],
    title: /\b(?:github|gitlab|gitee|stack\s?overflow|developer|mdn|npm|docker|kubernetes|python|react|vue|angular|node\.?js|typescript|javascript|vercel|netlify|firebase|postman|vs\s?code|dev\.to)\b|开发者|编程|代码托管|开源社区|开源项目|前端开发|后端开发|接口文档|api\s?docs?/i },
  { category: 'AI 工具', domains: ['chatgpt.com', 'openai.com', 'claude.ai', 'anthropic.com', 'gemini.google.com', 'aistudio.google.com', 'copilot.microsoft.com',
      'perplexity.ai', 'midjourney.com', 'huggingface.co', 'cursor.com', 'deepseek.com', 'kimi.com', 'doubao.com', 'tongyi.aliyun.com',
      'yiyan.baidu.com', 'x.ai', 'grok.com'],
    title: /\b(?:ai|chatgpt|openai|claude|anthropic|google\s?gemini|deepseek|perplexity|midjourney|copilot|hugging\s?face|kimi|mistral|grok|character\.ai)\b|人工智能|大模型|文心一言|通义千问|豆包|智谱清言|讯飞星火|腾讯元宝/i },
  { category: '邮箱', domains: ['mail.google.com', 'gmail.com', 'outlook.com', 'outlook.live.com', 'outlook.office.com', 'hotmail.com', 'mail.qq.com', 'exmail.qq.com',
      'mail.163.com', 'mail.126.com', '126.com', 'mail.sina.com.cn', 'mail.sohu.com', 'mail.yahoo.com', 'proton.me', 'fastmail.com',
      'mail.zoho.com', 'mail.com', 'mail.icloud.com'],
    title: /\b(?:gmail|googlemail|outlook|hotmail|proton\s?mail|yahoo\s?mail|qq\s?mail|163\s?mail|126\s?mail|icloud\s?mail|fastmail|zoho\s?mail|mail\.com|webmail)\b|邮箱|电子邮箱|电子邮件|邮件客户端/i },
  { category: '办公', domains: ['notion.so', 'docs.google.com', 'sheets.google.com', 'slides.google.com', 'forms.google.com', 'calendar.google.com', 'meet.google.com',
      'workspace.google.com', 'office.com', 'microsoft365.com', 'teams.microsoft.com', 'sharepoint.com', 'wps.cn', 'docs.qq.com',
      'meeting.tencent.com', 'feishu.cn', 'dingtalk.com', 'wecom.qq.com', 'work.weixin.qq.com', 'yuque.com', 'trello.com', 'slack.com', 'zoom.us'],
    title: /\b(?:notion|office\s?(?:365|online)|microsoft\s?365|microsoft\s?teams|google\s?(?:docs|sheets|slides|forms|calendar|chat|meet|workspace)|sharepoint|slack|zoom|trello|asana|miro|wps|zoho|feishu|lark|dingtalk|tencent\s?meeting)\b|办公|文档|表格|幻灯片|演示文稿|在线文档|云文档|会议|视频会议|日历|待办|协同办公|团队协作|笔记|思维导图|流程图|白板|飞书|钉钉|企业微信|语雀|石墨文档/i },
  { category: '网盘', domains: ['drive.google.com', 'photos.google.com', 'onedrive.live.com', 'onedrive.com', 'dropbox.com', 'box.com', 'mega.nz', 'mega.io', 'pcloud.com',
      'pan.baidu.com', 'aliyundrive.com', 'alipan.com', 'pan.quark.cn', 'weiyun.com', 'jianguoyun.com', 'cloud.189.cn', 'icloud.com'],
    title: /\b(?:google\s?drive|google\s?photos|onedrive|dropbox|box\.com|mega(?:\.nz|\.io)|pcloud|icloud|cloud\s?storage)\b|网盘|云盘|云存储|文件同步|文件备份|百度网盘|阿里云盘|夸克网盘|微云|坚果云|天翼云盘/i },
  { category: '设计', domains: ['figma.com', 'adobe.com', 'behance.net', 'dribbble.com', 'canva.com', 'canva.cn', 'pinterest.com', 'unsplash.com', 'freepik.com',
      'iconfont.cn', 'artstation.com', 'zcool.com.cn', 'huaban.com', '58pic.com', 'gaoding.com', 'chuangkit.com', 'mastergo.com', 'js.design',
      'uisdc.com', 'fonts.google.com'],
    title: /\b(?:figma|adobe|behance|dribbble|canva|pinterest|unsplash|freepik|iconfont|artstation|design|designer|typography|mockup|wireframe|stock\s?photos?|ui|ux)\b|设计|素材|图库|海报|字体|图标|插画|摄影|配色|排版|原型|交互设计|视觉设计|站酷|花瓣网|稿定|即时设计/i },
  { category: '音乐', domains: ['music.youtube.com', 'music.163.com', 'y.qq.com', 'kugou.com', 'kuwo.cn', 'music.migu.cn', 'spotify.com', 'music.apple.com', 'soundcloud.com',
      'deezer.com', 'tidal.com', 'bandcamp.com', 'last.fm', 'ximalaya.com', 'qingting.fm', 'podcasts.google.com', 'music.amazon.com'],
    title: /\b(?:spotify|soundcloud|deezer|bandcamp|last\.fm|music|podcasts?|apple\s?music|youtube\s?music|qq\s?music|kugou|kuwo)\b|音乐|歌单|听歌|电台|播客|有声书|网易云音乐|QQ音乐|酷狗音乐|酷我音乐|咪咕音乐|喜马拉雅|蜻蜓FM/i },
  { category: '视频', domains: ['youtube.com', 'youtu.be', 'bilibili.com', 'b23.tv', 'iqiyi.com', 'youku.com', 'v.qq.com', 'mgtv.com', 'douyin.com', 'tiktok.com',
      'kuaishou.com', 'ixigua.com', 'acfun.cn', 'vimeo.com', 'twitch.tv', 'netflix.com', 'hulu.com', 'disneyplus.com', 'primevideo.com',
      'crunchyroll.com', 'huya.com', 'douyu.com', 'yangshipin.cn', 'cctv.com'],
    title: /\b(?:youtube|bilibili|iqiyi|youku|mgtv|douyin|tiktok|kuaishou|vimeo|twitch|netflix|hulu|disney\+?|hbo|prime\s?video|crunchyroll|videos?|movies?|streaming|tv\s?shows?|anime)\b|视频|影视|电影|电视剧|综艺|动漫|番剧|直播|短视频|在线视频|爱奇艺|优酷|腾讯视频|芒果TV|哔哩哔哩|西瓜视频|抖音|快手|虎牙|斗鱼|央视网|央视频/i },
  { category: '游戏', domains: ['steampowered.com', 'steamcommunity.com', 'epicgames.com', 'wegame.qq.com', 'game.qq.com', 'pvp.qq.com', 'lol.qq.com', 'taptap.com', 'taptap.cn',
      '4399.com', '7k7k.com', '3dmgame.com', 'gamersky.com', '17173.com', 'ign.com', 'mihoyo.com', 'miyoushe.com', 'hoyoverse.com', 'game.163.com',
      'xbox.com', 'playstation.com', 'nintendo.com', 'riotgames.com', 'blizzard.com', 'battle.net'],
    title: /\b(?:steam|epic\s?games|playstation|xbox|nintendo|riot\s?games|league\s?of\s?legends|valorant|blizzard|battle\.net|ubisoft|rockstar\s?games|itch\.io|taptap|4399|7k7k|wegame|mihoyo|hoyoverse|ign|gamespot|esports?|gaming|games|minecraft|fortnite|genshin)\b|游戏|手游|端游|网游|电竞|游戏攻略|小游戏|游戏主机|王者荣耀|和平精英|英雄联盟|原神|崩坏|星穹铁道|我的世界/i },
  { category: '学习', domains: ['coursera.org', 'edx.org', 'udemy.com', 'khanacademy.org', 'duolingo.com', 'quizlet.com', 'icourse163.org', 'xuetangx.com', 'imooc.com',
      'study.163.com', 'open.163.com', 'ke.qq.com', 'xuexi.cn', 'dedao.cn', 'cnki.net', 'arxiv.org', 'researchgate.net', 'scholar.google.com',
      'xueshu.baidu.com', 'translate.google.com', 'baike.baidu.com', 'wenku.baidu.com', 'wikipedia.org', 'leetcode.com', 'nowcoder.com',
      'w3schools.com', 'runoob.com', 'freecodecamp.org'],
    title: /\b(?:coursera|edx|udemy|khan\s?academy|duolingo|quizlet|wikipedia|britannica|scholar|arxiv|researchgate|cnki|leetcode|nowcoder|w3schools|runoob|freecodecamp|google\s?scholar|google\s?translate)\b|学习|课程|网课|在线教育|教育|培训|考试|题库|刷题|学术|论文|文献|图书馆|词典|百科|翻译|教程|慕课|大学|课堂|公开课|文库|学堂/i },
  { category: '阅读', domains: ['qidian.com', 'jjwxc.net', 'fanqienovel.com', 'qimao.com', 'weread.qq.com', 'book.qq.com', 'book.douban.com', 'books.google.com',
      'read.amazon.com', 'kindle.com', 'audible.com', 'goodreads.com', 'medium.com', 'substack.com'],
    title: /\b(?:kindle|audible|goodreads|substack|qidian|jjwxc|weread|fanqie|qimao)\b|阅读|小说|书架|书城|电子书|听书|网文|文学|读书|漫画|轻小说|起点中文网|晋江文学城|微信读书|QQ阅读|番茄小说|七猫小说/i },
  { category: '购物', domains: ['taobao.com', 'tmall.com', 'jd.com', 'pinduoduo.com', 'vip.com', '1688.com', 'aliexpress.com', 'goofish.com', 'dewu.com', 'smzdm.com',
      'you.163.com', 'amazon.com', 'amazon.co.jp', 'ebay.com', 'temu.com', 'shein.com', 'shopee.com', 'walmart.com', 'costco.com', 'ikea.com',
      'uniqlo.com', 'nike.com', 'store.apple.com', 'apps.apple.com', 'store.google.com', 'shopping.google.com', 'play.google.com'],
    title: /\b(?:taobao|tmall|amazon|ebay|aliexpress|temu|shein|shopee|walmart|costco|ikea|uniqlo|nike|shopping|e-?commerce|online\s?shopping|online\s?store|apple\s?store|google\s?play|google\s?store|microsoft\s?store|smzdm|dewu)\b|购物|商城|电商|网店|旗舰店|淘宝|天猫|京东|拼多多|唯品会|亚马逊|闲鱼|得物|当当|苏宁|什么值得买|1688|阿里巴巴|超市|百货/i },
  { category: '金融', domains: ['alipay.com', 'pay.weixin.qq.com', 'paypal.com', 'eastmoney.com', '10jqka.com.cn', 'xueqiu.com', 'futunn.com', 'coinbase.com', 'binance.com',
      'tradingview.com', 'finance.yahoo.com', 'finance.sina.com.cn', 'finance.qq.com', 'yicai.com'],
    title: /\b(?:alipay|paypal|eastmoney|10jqka|xueqiu|futunn|coinbase|binance|tradingview|finance|banking|payments?|stock\s?market|crypto|bitcoin|forex|yicai)\b|金融|支付|钱包|银行|证券|股票|股市|基金|理财|保险|借贷|贷款|信用卡|汇率|加密货币|比特币|数字货币|支付宝|微信支付|东方财富|同花顺|雪球|富途牛牛|财联社|第一财经/i },
  { category: '旅行', domains: ['ctrip.com', 'trip.com', 'qunar.com', 'fliggy.com', 'mafengwo.cn', '12306.cn', 'airchina.com.cn', 'booking.com', 'agoda.com', 'airbnb.com',
      'expedia.com', 'tripadvisor.com', 'skyscanner.net', 'kayak.com', 'marriott.com'],
    title: /\b(?:ctrip|trip\.com|qunar|fliggy|mafengwo|booking\.com|agoda|airbnb|expedia|tripadvisor|skyscanner|travel|tourism|flights?|hotels?|vacation|resort)\b|旅行|旅游|旅游攻略|旅行攻略|机票|酒店|民宿|住宿|景点|游记|自由行|跟团游|携程|去哪儿|飞猪|马蜂窝|同程|途牛|12306|中国国航/i },
  { category: '地图', domains: ['maps.google.com', 'map.baidu.com', 'map.qq.com', 'maps.bing.com', 'maps.apple.com', 'amap.com', 'gaode.com', 'openstreetmap.org', 'waze.com'],
    title: /\b(?:google\s?maps?|apple\s?maps?|baidu\s?maps?|amap|gaode|openstreetmap|waze|mapquest)\b|地图|路线规划|高德地图|高德导航|百度地图|腾讯地图|谷歌地图|苹果地图/i },
  { category: '资讯', domains: ['news.google.com', 'news.baidu.com', 'news.qq.com', 'news.163.com', '163.com', 'news.sina.com.cn', 'sina.com.cn', 'sohu.com', 'ifeng.com',
      'thepaper.cn', 'people.com.cn', 'xinhuanet.com', 'toutiao.com', '36kr.com', 'ithome.com', 'caixin.com', 'bbc.com', 'cnn.com', 'reuters.com',
      'nytimes.com', 'wsj.com', 'bloomberg.com', 'theguardian.com', 'techcrunch.com', 'theverge.com', 'news.ycombinator.com', 'news.yahoo.com'],
    title: /\b(?:news|newspapers?|headlines?|breaking\s?news|financial\s?times|bbc|cnn|reuters|nytimes|wsj|bloomberg|the\s?guardian|techcrunch|the\s?verge|msn|forbes|cnbc|36kr|ithome|ifeng|toutiao|caixin)\b|新闻|资讯|头条|快讯|日报|晚报|周刊|时评|媒体|新闻网|观察者网|澎湃新闻|新华网|人民网|环球网|财新|虎嗅|少数派|爱范儿|今日头条/i },
  { category: '社交', domains: ['x.com', 'twitter.com', 'facebook.com', 'instagram.com', 'threads.net', 'reddit.com', 'weibo.com', 'qq.com', 'wechat.com', 'telegram.org', 't.me',
      'whatsapp.com', 'discord.com', 'linkedin.com', 'snapchat.com', 'line.me', 'signal.org', 'bsky.app', 'quora.com', 'douban.com', 'zhihu.com',
      'xiaohongshu.com', 'tieba.baidu.com', 'blog.sina.com.cn'],
    title: /\b(?:twitter|facebook|instagram|reddit|weibo|wechat|weixin|whatsapp|telegram|discord|linkedin|snapchat|quora|bluesky|mastodon|xiaohongshu|douban|zhihu|tieba|facebook\s?messenger|signal\s?messenger)\b|社交|社交网络|社区|论坛|微博|微信|朋友圈|公众号|聊天|交友|贴吧|豆瓣|知乎|小红书|脉脉|腾讯QQ|QQ空间/i },
  { category: '搜索', domains: ['google.com', 'baidu.com', 'bing.com', 'duckduckgo.com', 'sogou.com', 'so.com', 'yahoo.com', 'yandex.com', 'naver.com', 'ecosia.org', 'search.brave.com', 'quark.cn'],
    title: /\b(?:google|baidu|bing|duckduckgo|yahoo|yandex|sogou|naver|ecosia|startpage|search\s?engine|brave\s?search)\b|搜索|搜索引擎|百度搜索|谷歌搜索|必应|搜狗搜索|360搜索|夸克搜索/i },
];

const DOMAIN_CATEGORIES = new Map<string, string>();
for (const { category, domains } of RULES) for (const domain of domains) DOMAIN_CATEGORIES.set(domain, category);

export function siteCategory(link: QuickLink): string | undefined {
  const host = getDomain(link.url).toLowerCase().replace(/\.$/, '');
  for (let domain = host; domain.includes('.'); domain = domain.slice(domain.indexOf('.') + 1)) {
    const category = DOMAIN_CATEGORIES.get(domain);
    if (category) return category;
  }
  const title = link.title.normalize('NFKC').trim();
  if (title) {
    for (const { category, title: pattern } of RULES) if (pattern.test(title)) return category;
  }
  return undefined;
}
