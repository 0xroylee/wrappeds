import { YEAR } from '../config/brand';
import type { zhHant } from './zh-Hant';

export const zhHans: Record<keyof typeof zhHant, string> = {
  tagline: `把 ${YEAR} 的照片做成一支回顾短片`,
  privacy: '照片只在你的手机上处理，不会上传。',
  pick: '选择 6–30 张照片',
  picked: '已选 {n} 张',
  make: '制作视频',
  preparing: '正在读取照片…',
  exporting: '正在制作 {n}%',
  download: '下载视频',
  unsupported: '这个浏览器无法制作视频，请改用最新版的 Safari 或 Chrome。',
  failed: '制作失败，请再试一次。',
  videoTitle: `${YEAR}`,
  videoSubtitle: '我的这一年',
  outro: `谢谢你，${YEAR}`,
};
