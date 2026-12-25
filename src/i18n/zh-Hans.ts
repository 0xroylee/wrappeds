import { YEAR } from '../config/brand';
import type { zhHant } from './zh-Hant';

export const zhHans: Record<keyof typeof zhHant, string> = {
  tagline: `把 ${YEAR} 的照片做成一支回顾短片`,

  headline: `把你的 ${YEAR}，\n做成一支短片`,
  free: '免费',
  noSignup: '免注册',
  noUpload: '照片不会上传',
  templatesHeading: '5 种模板',
  swipeMore: '左右滑看更多',
  templateFlash: '快闪',
  templatePolaroid: '拍立得',
  templateFilm: '胶片',
  templateGrid: '九宫格',
  templateMonths: '十二个月',
  stepPick: '选 6–30 张',
  stepPreview: '马上看到成品',
  stepSave: '存进相册',
  pickFromAlbum: '从相册选照片',

  cancel: '取消',
  preparingTitle: '准备照片',
  preparingHeading: '正在准备照片',
  preparingPrivacy: '照片只在这部手机里处理，不会上传',
  preparingHint: '好了会自动打开编辑画面',
  unreadable: '有 {n} 张无法读取，已略过',
  truncated: '已保留前 30 张',

  photos: '照片',
  photosCount: '{n} 张',
  photoCount: '{n} 张照片',
  length: '约 {n} 秒 · 720p',
  atLeast: '至少要 6 张',
  needMore: '还差 {n} 张',
  needMoreToPreview: '再选 {n} 张就能预览',
  range: '至少 6 张，最多 30 张',
  pickMore: '再选照片',
  addPhotos: '加照片',
  sheetDone: '完成',
  sheetHint: '至少 6 张',
  removePhoto: '删除第 {n} 张',

  make: '制作视频',
  exporting: '正在制作 {n}%',
  download: '下载视频',
  unsupported: '这个浏览器无法制作视频，请改用最新版的 Safari 或 Chrome。',
  failed: '制作失败，请再试一次。',

  videoTitle: `${YEAR}`,
  videoSubtitle: '我的这一年',
  outro: `谢谢你，${YEAR}`,
};
