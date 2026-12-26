/* 深州市旧州中学像素校园 - 共享地图数据（前端绘制 + Node 服务端碰撞校验共用）
   坐标系：世界像素，北上南下。WORLD.w x WORLD.h
   地图放大（2026-12-22 用户要求楼间距大些）：建筑/设施的中心位置按
   SCALE=1.45 等比拉开，建筑占地只放大 BUILD_SCALE=1.08，人物、球桌、
   雕像等保持原大小 —— 于是道路、草坪、楼间距明显变宽敞。
   下面建筑表里写的是放大前的设计中心坐标 (cx,cy) 与原占地 (w,h)，
   运行时统一变换成实际坐标 (x,y,w,h)，相对布局与放大前完全一致。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CampusMap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SCALE = 1;        // 位置坐标缩放（世界 2200x3000 -> 3190x4350）
  var BUILD_SCALE = 1;  // 建筑占地缩放（只略放大，间距靠位置拉开）
  function px(v) { return Math.round(v * SCALE); }
  // 北上: 东西向校园, 东门/育才街在东。2026-12-26 大操场北挪600:
  // 世界向北扩600 (y范围 minY=-600..2600, h为总高3200), 其余建筑坐标不变
  var WORLD = { w: 3600, h: 3200, minY: -600 };
  var SPAWN = { x: 2450, y: 2310 }; // 东南门(南门)内出生, 向北进校
  // 留言墙（东南门西北侧），玩家中心距墙中心 <= radius 才可留言（服务端校验）
  var WALL = { w: 220, h: 70, radius: 210 };
  WALL.cx = 2280; WALL.cy = 2220;
  WALL.x = WALL.cx - WALL.w / 2; WALL.y = WALL.cy - WALL.h / 2;

  // 作者 NPC「谢承1」：东南门内、留言墙东南侧迎客（不挡出生点/中轴大道），
  // 欢迎气泡按时间确定性轮播（所有人看到同一句），打招呼由服务端广播回应
  var AUTHOR_NPC = { name:'谢承1', x:2620, y:2200, radius:175,
    lines:['欢迎来到深州市旧州中学！👋','我是谢承1，这个校园的作者 ⭐','抖音 Xcheng1312，关注一下呗','去留言墙留个言吧，就在旁边','教学楼、食堂、宿舍都能进去逛逛','小操场能打篮球'],
    replies:['你好呀！欢迎回学校 🏫','嘿嘿，被你发现啦 ⭐','玩得开心！记得去留言墙打卡','抖音 Xcheng1312 等你哦','有啥想加的，去留言墙告诉我','旧州中学，欢迎你！'] };

  // 建筑：cx,cy 为放大前设计中心，w,h 为原占地；变换后得到实际 x,y,w,h
  function building(o) {
    var w = Math.round(o.w * BUILD_SCALE), h = Math.round(o.h * BUILD_SCALE);
    o.x = Math.round(o.cx * SCALE - w / 2);
    o.y = Math.round(o.cy * SCALE - h / 2);
    o.w = w; o.h = h; delete o.cx; delete o.cy;
    return o;
  }
  var BUILDINGS = [
    // 北上标注图对齐: 北宿舍/小操场/小卖部, 东初中部宿舍/东门/育才街,
    // 中实验/综合/花园, 西食堂/打水, 南教学楼x3/厕所/东南门/车棚
    building({ id:'dorm-a', label:'宿舍（北楼）', cx:1850, cy:280, w:820, h:200, floors:5, roof:'#e58aa5', facade:'#f2c94c', style:'yellow' }),
    // 宿舍南楼西端收窄让主直路+小卖部(东缘2260不变, 西缘1740, 门cx2000)
    building({ id:'dorm-b', label:'宿舍（南楼）', cx:2000, cy:820, w:520, h:200, floors:5, roof:'#e58aa5', facade:'#f2c94c', style:'yellow' }),
    // 小卖部·眼镜店移到主直路北头正对路口: 门(1617,905)朝南正对直路中心线
    building({ id:'market', label:'小卖部', cx:1617, cy:820, w:220, h:170, floors:1, roof:'#1f8a80', facade:'#f3e6cf' }),
    building({ id:'junior-dorm', label:'初中部宿舍', cx:3130, cy:820, w:520, h:200, floors:5, roof:'#e58aa5', facade:'#f2c94c', style:'yellow' }),
    building({ id:'gate-ne', label:'东北门', cx:3480, cy:280, w:120, h:190, floors:1, roof:'#a8432f', facade:'#f7ecd8' }),
    building({ id:'gate-east', label:'东门', cx:3480, cy:700, w:120, h:190, floors:1, roof:'#a8432f', facade:'#f7ecd8' }),
    // 食堂收窄让小卖部南北直路+花园(西缘x250不变, 东缘910, 门cx580)
    building({ id:'canteen', label:'食堂', cx:580, cy:1150, w:660, h:420, floors:2, roof:'#3f6fb5', facade:'#f6d365', style:'yellow' }),
    // 打水水管处不是房子: 见下方 WATER_PIPES(西墙一排竖管, 无室内)
    // 实验楼西端收窄/东移让主直路(东缘2260不变, 西缘1684在路东, 门cx1972朝南)
    building({ id:'lab', label:'实验楼', cx:1972, cy:1300, w:576, h:225, floors:3, roof:'#6e3328', facade:'#9c4a36', style:'peach' }),
    building({ id:'main', label:'综合楼', cx:3050, cy:1300, w:760, h:245, floors:3, roof:'#6e3328', facade:'#a6533d', style:'peach' }),
    // 教学楼层数(用户2026-12-26: 除东南L楼两层外, 其他教学楼都是三楼)
    building({ id:'teach-junior', label:'初中部教学楼', cx:600, cy:1900, w:700, h:205, floors:3, roof:'#3f6fb5', facade:'#f2c94c', style:'yellow' }),
    // 两栋教学楼各收窄让主直路从楼间笔直穿过(间隙1550-1685, 路1557-1677)
    building({ id:'teach-1', label:'教学楼', cx:1260, cy:1900, w:580, h:205, floors:3, roof:'#e58aa5', facade:'#f4b183', style:'peach' }),
    building({ id:'teach-2', label:'教学楼', cx:1975, cy:1900, w:580, h:205, floors:3, roof:'#6e3328', facade:'#9c4a36', style:'peach' }),
    building({ id:'teach-3', label:'教学楼', cx:2950, cy:1900, w:650, h:205, floors:3, roof:'#6e3328', facade:'#a6533d', style:'peach' }),
    // 厕所挪到小人站处(用户2026-12-26: 原来弄错楼了): 粉顶教学楼
    // teach-1(x970-1550)正南对着, 小人约x1156在南侧路以南草地;
    // 厕所x978-1338与teach-1西段对齐, 西缘贴新栅栏东侧
    building({ id:'wc-south', label:'男厕 女厕', cx:1158, cy:2380, w:360, h:110, floors:1, roof:'#8b97a5', facade:'#eef0ea' }),
    // 南门(东南门)向北进: 左手(西)器材室小屋, 右手(东)门岗警卫室
    building({ id:'sports-equip', label:'体育器材室', cx:2180, cy:2400, w:170, h:120, floors:1, roof:'#7a8aa0', facade:'#ecefe8' }),
    building({ id:'gate-se', label:'东南门', cx:2450, cy:2420, w:260, h:110, floors:1, roof:'#a8432f', facade:'#f7ecd8' }),
    building({ id:'guard-room', label:'门岗警卫室', cx:2720, cy:2400, w:170, h:120, floors:1, roof:'#a8432f', facade:'#f7ecd8' }),
    building({ id:'bike-shed', label:'车棚', cx:3120, cy:2465, w:400, h:130, floors:1, roof:'#3f6fb5', facade:'#efe3cb', special:'shed' }),
    // 东南角 L 楼(卫星图红框, 贴东墙/育才街, 东南门东北): 整栋是两层
    // 教学楼(用户2026-12-26: L楼是教学楼两层的), 只有拐过去那一小段
    // (东端南拐)第一层是医务室; shapeRects 为真实轮廓(碰撞/绘制/minimap),
    // x/y/w/h 为外接框。车棚在西南, 保留不删。
    { id:'teach-se', label:'教学楼', x:2950, y:2180, w:530, h:300, floors:2,
      roof:'#6e3328', facade:'#a6533d', style:'peach', special:'teach-clinic',
      shapeRects:[{ x:2950, y:2180, w:530, h:150 },      // 东西向长条主体
                  { x:3360, y:2330, w:120, h:150 }] },  // 东端往南拐

    { id:'wall', label:'留言墙', x:WALL.x, y:WALL.y, w:WALL.w, h:WALL.h, floors:0, special:'wall' }
  ];


  // 花园：小卖部东南草坪，cx 为中心，baseY 为基座底边；基座占地即碰撞（大小不变）
  var STATUE = { cx: 1750, baseY: 900, w: 104, h: 44 };
  STATUE.x = STATUE.cx - STATUE.w / 2; STATUE.y = STATUE.baseY - STATUE.h;

  // 高考倒计时牌：长楼教学楼南边、北道栅栏北侧走廊（用户站位：教学楼门
  // 东南一带，厕所西侧空地）；整体约 0.65 倍缩小，底座 x753-867,y1630-1655，
  // 南侧留34px可绕行、北侧走廊宽敞，不挡教学楼/宿舍楼门；红色圆盘雕塑
  // 造型，cx 中心、baseY 底座底边，底座占地即碰撞；radius 内可点开看大图
  var GAOKAO_SIGN = { cx: 2300, baseY: 1080, w: 114, h: 25, radius: 210 };
  GAOKAO_SIGN.x = GAOKAO_SIGN.cx - GAOKAO_SIGN.w / 2;
  GAOKAO_SIGN.y = GAOKAO_SIGN.baseY - GAOKAO_SIGN.h;

  /* 水果窗口 x5（用户红框：小卖部西边空地、食堂东/北、栅栏南道以南）：
     一排 5 个窗口 x612-1056、y1906-1984，小卖部西缘1069以西，食堂北缘
     2046以北，南侧留走廊站人。平时只开靠近小卖部的两个（东边2个，
     openByDefault），其余拉卷帘；下雨天开不开由前端按真实天气+日期
     确定性决定（全员一致）。整排占地即碰撞。 */
  var FRUIT_STALLS = { x:2260, y:880, w:444, h:78, radius:190, stalls:[] };
  for (var fi = 0; fi < 5; fi++) {
    var fx = FRUIT_STALLS.x + fi * 90;
    FRUIT_STALLS.stalls.push({ id:'fruit-' + (fi + 1), n:fi + 1,
      x:fx, y:FRUIT_STALLS.y, w:84, h:FRUIT_STALLS.h,
      cx:fx + 42, cy:FRUIT_STALLS.y + FRUIT_STALLS.h / 2,
      openByDefault: fi >= 3 }); // 靠近小卖部的两个
  }
  FRUIT_STALLS.cx = FRUIT_STALLS.x + FRUIT_STALLS.w / 2;
  FRUIT_STALLS.cy = FRUIT_STALLS.y + FRUIT_STALLS.h / 2;

  // 操场椭圆：中心按 SCALE 拉开，半径放大 1.25 倍（跑道更宽敞）
  var TRACK = { cx: 450, cy: -180, rx: 330, ry: 380 }; // 西北大操场跑道(2026-12-26 北挪600, 原cy420, 形状大小不变, y-560..200)
  // 大操场小门+小过道：操场南入口小门, 过道南接西侧长路北端东折段
  var TRACK_GATE = { x: 450, y: 230, label:'去大操场小门' };
  var TRACK_PATH = { x: 422, y: 200, w: 56, h: 140 };
  /* 操场升旗台（用户站位：足球场南边线与南侧跑道之间、中线正南）：
     台座 x1394-1564、y1000-1048，北距足球场南线 27px，南距跑道面
     (草坪南缘 y1066) 18px，整座不占跑道、跑道通行不受影响；
     台座占地即碰撞，cx 中心、baseY 台座底边 */
  var TRACK_FLAG = { cx: TRACK.cx, baseY: TRACK.cy + 265, w: 170, h: 48 };
  TRACK_FLAG.x = TRACK_FLAG.cx - TRACK_FLAG.w / 2;
  TRACK_FLAG.y = TRACK_FLAG.baseY - TRACK_FLAG.h;
  /* 青春纪念墙（专属怀念打卡地）：综合楼前广场东侧，老照片墙 + 毕业季布置 +
     怀旧相框，专门站前面拍照发抖音。cx 中心、baseY 墙基底边，墙基占地即碰撞，
     南侧红毯站位拍照；原版寻宝打卡不受影响。 */
  var MEMORIAL_WALL = { cx: 1750, baseY: 1080, w: 430, h: 34 };
  MEMORIAL_WALL.x = MEMORIAL_WALL.cx - MEMORIAL_WALL.w / 2;
  MEMORIAL_WALL.y = MEMORIAL_WALL.baseY - MEMORIAL_WALL.h;
  // 东侧篮球场区：位置按 SCALE，场地宽 x1.2、高 x1.3
  var COURTS = { x: 1440, y: 430, w: 820, h: 250 }; // 小操场(南北两宿舍之间, 与宿舍同宽对齐, 东缘2260在大道路西)
  /* 大花园（用户 2026-12-26 20:59 红框: 「这个花园改到这么到」「里面没有道」）:
     红框西起原花园西缘x960, 东到主直路西缘x1557(红框东线贴主直路,
     主直路x1557-1677定死不动、不进园), 北沿原花园北缘y1030,
     南到横路(y1580)以北y1550。原西侧支路(x1220-1340)穿园段和
     园内十字铺装小路全部去掉, 东边草地并入, 整片连成一块花园,
     里面没有道 —— 只有花丛/树/长椅, 花丛之间留草地间隙可走。
     食堂收窄(东缘910)让位, 园西留50px通道。面积 597x520。 */
  var GARDEN = { id:'garden', label:'花园', x:960, y:1030, w:597, h:520 };
  GARDEN.cx = GARDEN.x + GARDEN.w / 2; GARDEN.cy = GARDEN.y + GARDEN.h / 2;
  GARDEN.beds = [                                                            // 六块花丛(碰撞), 间隙草地可走
    { x:978, y:1048, w:170, h:207 }, { x:1188, y:1048, w:170, h:207 }, { x:1398, y:1048, w:141, h:207 },
    { x:978, y:1325, w:170, h:207 }, { x:1188, y:1325, w:170, h:207 }, { x:1398, y:1325, w:141, h:207 }];
  GARDEN.trees = [ { x:1030, y:1120 }, { x:1260, y:1180 }, { x:1460, y:1120 },
                   { x:1030, y:1430 }, { x:1260, y:1490 }, { x:1460, y:1430 },
                   { x:1100, y:1500 }, { x:1330, y:1100 } ];
  GARDEN.benches = [ { x:1158, y:1160 }, { x:1368, y:1160 },                // 花丛间草地间隙长椅
                     { x:1158, y:1420 }, { x:1368, y:1420 } ];
  // 南北大道（东南门正对, 向北到小操场南）: 西侧建筑东缘须 < AVENUE.x
  var AVENUE = { x:2380, y:680, w:140, h:1740 };
  /* 打水水管处（用户 2026-12-26 红圈: 食堂西南、沿西墙到初中部教学楼西端;
     后又要求「把这俩水管处连起来」）: 只有一排竖着的水管, 没有房子/棚顶。
     贴西墙南北向一整排立管+龙头+水槽, 横路(y1580-1660)处不再断开,
     中间补管、水槽/地坪连续; 水管 x84-150 在西侧长路(x156-246)西边,
     横路西端止于 x166, 不压路面。薄碰撞, 东侧通道全程可走、能站管前打水。 */
  var WATER_PIPES = { id:'water-pipes', label:'打水水管处', x:84, w:66,
    segments:[{ y:1405, h:570 }], pipes:[] };   // 一整段 y1405-1975
  for (var wpi = 0; wpi < 10; wpi++)            // 10 根, 间距 55 一致(含横路处两根)
    WATER_PIPES.pipes.push({ x:112, y:1435 + wpi * 55 });
  /* 西侧长路（用户 2026-12-26: 西边一条长路往北延伸, 大操场北挪600后通到操场）:
     南北向主段贴食堂/初中部教学楼西侧、水管排东侧 (x156-246, 宽90),
     南端到水管排南端/初中部教学楼南一带 (y1975), 穿横路(y1580-1660)连通,
     往北直通挪后操场南边; 北端折向东 (y250-340, 操场南缘200以南),
     接到去大操场小门/TRACK_PATH (x422-478,y200-340), 路面连续进操场。
     不压食堂(x250起)/水管(x84-150)/花坛, 其余建筑不动。 */
  var WEST_ROAD = { id:'west-road', label:'西侧长路', x:156, y:250, w:90, h:1890,
    segments:[{ x:156, y:250, w:90, h:1890, vert:true },      // 南北主段 y250-2140(南接教学楼南侧横路)
              { x:156, y:250, w:322, h:90, vert:false }] };   // 北端东折段 x156-478, 接操场小门过道

  /* 栅栏+常开栅栏门（用户 2026-12-26: 原来弄错楼了, 挪到小人站处）:
     南北向一排铁栅栏贴粉顶教学楼 teach-1 西缘(x970) x962-970,
     在初中部教学楼东缘(x950)与 teach-1 之间, 不压主直路不穿墙;
     北端接 teach-1 北墙西角(y1798), 往南穿教学楼南侧路(y2060-2140),
     一直连到新厕所(x978-1338)北墙西端(y2325), 整排一整条不断口;
     教学楼南侧路东西向在栅栏处被封, 绕最下面门过; 只留最下面一个
     常开门: 门洞 y2235-2325 (南侧路以南、紧贴厕所北墙, 宽90, 无碰撞),
     门扇敞开贴栅栏西侧本体 (leaf x950-962,y2145-2235, 不另设碰撞),
     从这儿东西穿过。旧 teach-2 南边栅栏/厕所全部去掉恢复空地。 */
  var LAB_FENCE = { id:'lab-fence', label:'栅栏', x:962, w:8, y:1798, h:527,
    segments:[{ x:962, y:1798, w:8, h:437 }],                   // 栅栏本体一整段 y1798-2235(碰撞, 无断口)
    gates:[{ x:962, y:2235, w:8, h:90, label:'栅栏门' }],        // 最下面唯一门洞 y2235-2325(无碰撞常开, 接厕所北墙)
    leaves:[{ x:950, y:2145, w:12, h:90 }] };                    // 常开门扇敞开贴栅栏西侧本体
  LAB_FENCE.gate = LAB_FENCE.gates[0];                          // 兼容旧引用
  LAB_FENCE.leaf = LAB_FENCE.leaves[0];
  /* 黄色电话 x4（用户 2026-12-26 追加: 挪到黑点这）: teach-2 南侧路
     以南草地一排4个黑点, 原竖向小路(x2053-2093)西2东2, 器材室北边;
     黑点中心约x1813/1885/2151/2229,y2260。亭子不是小房子——无室内/
     入口, 黄电话建模不变, 小碰撞, 不压南侧路/主直路/器材室, 能走近。
     实验楼南旧位置清掉。 */
  var PHONE_BOOTHS = [
    { id:'booth-1', label:'电话亭', x:1789, y:2240, w:48, h:40 },
    { id:'booth-2', label:'电话亭', x:1861, y:2240, w:48, h:40 },
    { id:'booth-3', label:'电话亭', x:2127, y:2240, w:48, h:40 },
    { id:'booth-4', label:'电话亭', x:2205, y:2240, w:48, h:40 }
  ];

  /* ---------- 道路网（用户 2026-12-26: 路正对小卖部 + 把路都让开、优化细节） ----------
     数据驱动: 前端按此绘制、minimap 同步、测试校验连通/不压建筑。
     kind: road=铺装路(路缘+中线), path=门前小路, apron=门前空地/广场(素面铺装)。
     原则: 路不钻楼底、不压宣传栏/花园; 每栋入口有路面直达最近的路;
     交叉口路面连通无草地断口。建筑坐标一律未动。 */
  var ROADS = [
    // 小卖部门前路: 东西向正对店门(门 x1617,y905), 与主直路十字相交,
    // 东通大道/育才街; 西端经食堂北侧路接西侧长路
    { id:'market-front', label:'小卖部门前路', kind:'road', x:1150, y:920, w:2350, h:80, vert:false },
    { id:'market-west-lane', label:'食堂北侧路', kind:'road', x:156, y:860, w:1351, h:80, vert:false },
    { id:'market-apron', label:'小卖部门前空地', kind:'apron', x:1507, y:905, w:220, h:35, vert:false },
    // 主直路（用户 2026-12-26 纠正: 教学楼间支路那条线往北笔直连通,
    // 穿过实验楼原西端位置, 走到头是小卖部, 中间没有一点东西挡着;
    // 不用改成大道）: 单个连续矩形 x1557-1677 宽120, 中心线 x1617
    // 与教学楼间支路中心/小卖部门口(1617,905)对齐; 北起店门口与门前
    // 东西路十字相交, 笔直往南穿横路、穿教学楼间隙, 南接教学楼南侧路。
    // 实验楼/宿舍南楼收窄东让、电话亭全在路东草地、栅栏贴 teach-1 西缘,
    // 路面不被任何建筑/亭/栏杆/宣传栏/路灯压住。
    { id:'market-south-road', label:'小卖部主直路', kind:'road', x:1557, y:905, w:120, h:1235, vert:true },
    // 西侧支路南段(用户2026-12-26: 花园扩到红框, 里面没有道 —— 穿园段
    // x1220-1340,y905-1660全部去掉并入花园; 只留横路以南到教学楼北墙一段)
    { id:'west-lane-road', label:'西侧支路', kind:'road', x:1220, y:1660, w:120, h:138, vert:true },
    // 横路: 西端止于水管排东侧(x166), 与西侧长路交叉连通, 东到育才街
    { id:'cross-road', label:'横路', kind:'road', x:166, y:1580, w:3334, h:80, vert:false },
    // 教学楼南侧横路: 西接西侧长路南端, 东到育才街, 各教学楼门前空地接它
    { id:'south-lane', label:'教学楼南侧路', kind:'road', x:156, y:2060, w:3344, h:80, vert:false },
    // (教学楼间支路已并入主直路 market-south-road, 同一条线北通小卖部)
    // 各入口门前小路/空地
    { id:'canteen-path', label:'食堂门前路', kind:'path', x:535, y:1360, w:90, h:220, vert:true },
    { id:'lab-path', label:'实验楼门前路', kind:'path', x:1927, y:1413, w:90, h:167, vert:true },
    { id:'main-path', label:'综合楼门前路', kind:'path', x:3005, y:1423, w:90, h:157, vert:true },
    { id:'dorm-a-west-apron', label:'宿舍北楼西门前空地', kind:'apron', x:1600, y:380, w:90, h:50, vert:true },
    { id:'dorm-a-east-apron', label:'宿舍北楼东门前空地', kind:'apron', x:2010, y:380, w:90, h:50, vert:true },
    { id:'teach-junior-apron', label:'初中部教学楼门前空地', kind:'apron', x:555, y:2003, w:90, h:57, vert:true },
    { id:'teach-1-apron', label:'教学楼门前空地', kind:'apron', x:1215, y:2003, w:90, h:57, vert:true },
    { id:'teach-2-apron', label:'教学楼门前空地', kind:'apron', x:1930, y:2003, w:90, h:57, vert:true },
    { id:'teach-3-apron', label:'教学楼门前空地', kind:'apron', x:2905, y:2003, w:90, h:57, vert:true },
    // 花园里面没有道: 原南北园口接路一并去掉
    // 小操场东南角接大道(原草地断口)
    { id:'courts-connector', label:'小操场接大道', kind:'apron', x:2260, y:640, w:260, h:80, vert:false },
    // 留言墙北侧空地接教学楼南侧路; 作者 NPC 东侧小广场接大道
    { id:'wall-apron', label:'留言墙前空地', kind:'apron', x:2170, y:2140, w:220, h:45, vert:false },
    { id:'author-plaza', label:'大道东侧小广场', kind:'apron', x:2520, y:2140, w:240, h:120, vert:false },
    // 厕所(teach-1正南): 东侧小路南下接南侧路 + 南侧门前空地
    { id:'wc-east-path', label:'厕所东侧路', kind:'path', x:1338, y:2140, w:40, h:335, vert:true },
    { id:'wc-apron', label:'厕所门前空地', kind:'apron', x:978, y:2435, w:360, h:75, vert:false },
    // 器材室/门岗门前空地 + 门岗西侧小路(东南门与警卫室之间)
    { id:'sports-apron', label:'器材室门前空地', kind:'apron', x:2095, y:2475, w:530, h:35, vert:false },
    { id:'guard-path', label:'门岗西侧路', kind:'path', x:2585, y:2140, w:45, h:370, vert:true },
    { id:'guard-apron', label:'门岗门前空地', kind:'apron', x:2580, y:2460, w:320, h:50, vert:false },
    // L楼教学楼西侧小路(教学楼南侧路南下) + 门前走廊(教学楼南门/车棚北口共用)
    // + 拐角段医务室南门前空地(车棚南侧通道东延到拐角段南立面, 接门岗空地)
    { id:'clinic-lane', label:'教学楼西侧路', kind:'path', x:2860, y:2140, w:90, h:260, vert:true },
    { id:'clinic-corridor', label:'教学楼门前走廊', kind:'apron', x:2860, y:2330, w:500, h:70, vert:false },
    { id:'clinic-apron', label:'医务室门前空地', kind:'apron', x:2860, y:2480, w:620, h:50, vert:false },
    // 东门/东北门西侧接育才街小路
    { id:'gate-east-path', label:'东门小路', kind:'path', x:3440, y:795, w:60, h:125, vert:true },
    { id:'gate-ne-path', label:'东北门小路', kind:'path', x:3440, y:375, w:60, h:230, vert:true }
  ];
  // 宣传栏: 大道西侧教学楼北侧空地, 南移让开横路(原第一块压横路南缘)
  var NOTICE_BOARDS = [ { x:2268, y:1700 }, { x:2268, y:1760 }, { x:2268, y:1820 } ];
  // 路灯: 沿大道/西侧长路/横路/南侧路路边草地, 不占路面/建筑(原长江坐标已弃)
  var LAMPS = [ [2355,760],[2545,820],[2355,1240],[2545,1340],[2355,1900],[2545,1900],
                [2355,2280],[2545,2320],[258,420],[258,760],[140,1240],[2900,1025],
                [1000,1565],[2850,1565],[700,2040],[1500,2040],[2750,2040] ];

  /* ---------- 互动运动区 ----------
     乒乓球桌：中部老师宿舍（teacher-mid）北侧空地，12 张浅灰石质球台
     全部竖着放（长边南北向、球网东西向），一排并列，玩家站南北两端；
     桌区与宿舍之间有一条与宿舍等长的绿化带，留两条小路缺口，
     东西两侧也可进出。篮球场按绘制的 3 块划分；羽毛球两块在操场东侧弯道内侧红区
     （足球场东端、篮球场西边、乒乓球台区北边）上下排布，每场独立。 */
  var TT_TABLES = []; // 乒乓球桌先去掉（用户 2026-12-26，到时候再说）
  var teacherMid = BUILDINGS.filter(function (b) { return b.id === 'teach-junior'; })[0];
  var GREENBELT = { x: 1450, y: 760, w: 0, h: 0, segments: [] }; // 厚度不变，南侧留41px通道
  (function () {
    var gaps = [[px(1680), px(1724)], [px(1880), px(1924)]]; // 小路缺口（放大前坐标变换）
    var start = GREENBELT.x, end = GREENBELT.x + GREENBELT.w;
    gaps.forEach(function (gp) {
      GREENBELT.segments.push({ x: start, y: GREENBELT.y, w: gp[0] - start, h: GREENBELT.h });
      start = gp[1];
    });
    GREENBELT.segments.push({ x: start, y: GREENBELT.y, w: end - start, h: GREENBELT.h });
  })();
  GREENBELT.segments = []; // 去掉绿植
  var BASKETBALL = [];
  for (var bi = 0; bi < 1; bi++) {
    var by = COURTS.y + bi * (COURTS.h / 3);
    BASKETBALL.push({ id: 'bb-' + (bi + 1), kind: 'bb',
      x: COURTS.x, y: by, w: COURTS.w, h: COURTS.h,
      cx: COURTS.x + COURTS.w / 2, cy: by + COURTS.h / 2 - 4,
      hoops: [ { x: COURTS.x + 70, y: by + COURTS.h / 2 - 4 }, { x: COURTS.x + COURTS.w - 70, y: by + COURTS.h / 2 - 4 } ] });
  }
  // 羽毛球场 x2：东弯道内侧红区及相邻空地（不压篮球场/乒乓球台，东距篮球场77px）
  var BADMINTON = [];
  var ZONES = TT_TABLES.concat(BASKETBALL, BADMINTON);
  function zoneById(id) {
    for (var i = 0; i < ZONES.length; i++) if (ZONES[i].id === id) return ZONES[i];
    return null;
  }
  // 玩家是否在某活动区的可加入范围内（服务端校验与前端按钮共用）
  function nearZone(z, x, y) {
    if (!z) return false;
    if (z.kind === 'tt') return Math.hypot(x - z.cx, y - z.cy) <= 200; // 竖桌：南北两端及绿化带南侧都算靠近
    if (z.kind === 'bb') return x >= z.x - 6 && x <= z.x + z.w + 6 &&
                                y >= z.y - 6 && y <= z.y + z.h + 6;
    return x >= z.x - 36 && x <= z.x + z.w + 36 &&
           y >= z.y - 36 && y <= z.y + z.h + 36; // bd 羽毛球场（含场边）
  }
  // 活动站位（加入时服务端落点 / 等待站位）：乒乓球 slot 0 北端、1 南端；羽毛球左/右端
  function zoneSpot(z, slot) {
    if (z.kind === 'tt') return { x: z.cx, y: z.cy + (slot === 0 ? -54 : 54) };
    if (z.kind === 'bd') return { x: z.cx + (slot === 0 ? -115 : 115), y: z.cy };
    return { x: z.cx + ((slot % 5) - 2) * 56, y: z.cy + (slot < 5 ? -34 : 40) };
  }

  /* 铁栅栏（用户附图纠正：没有开口，黑线怎么画就怎么做）：
     两道平行的东西向栅栏形成一个长条封闭带。用户反馈栏杆带太宽、厕所被
     圈在里面，要求把栏杆往里推、厕所放出来：北道南推到厕所南边
     (y=1696，厕所南缘1644以南、门前留45px走廊，厕所位于栅栏带外面)，
     南道北移到小卖部北侧 (y=1886，小卖部北缘1892以北)，两道间距收窄为190，
     两道东端在中轴大道西缘 (x=1481) 连起来封口，西端都接到西墙。
     南北通行绕东边中轴大道走。 */
  var FENCE = { x1: 70, x2: 70, yNorth: 70, ySouth: 70, segments: [] };
  function phoneWall(id, label, x, y, opts) {
    opts = opts || {};
    var w = { id:id, label:label, x:x, y:y,
              w:opts.w || 252, h:opts.h || 148, radius:215, phones:[],
              vertical:!!opts.vertical, canopy:!!opts.canopy, single:!!opts.single };
    w.cx = x + w.w / 2; w.cy = y + w.h / 2;
    for (var i = 0; i < 5; i++)
      w.phones.push({ id:id + '-' + (i + 1), wall:id, n:i + 1,
                      cx: (w.single || w.vertical) ? w.cx : x + 30 + i * 48,
                      // 竖墙五台一列：等距排满墙高，中间一台在墙中心
                      cy: w.vertical ? (w.single ? y + (w.h > 100 ? 52 : 34)
                                                  : y + 46 + i * (w.h - 92) / 4)
                                     : y + 42 });
    return w;
  }
  var PHONE_WALLS = []; // 去掉所有电话
  function phoneWallById(id) {
    for (var i = 0; i < PHONE_WALLS.length; i++)
      if (PHONE_WALLS[i].id === id) return PHONE_WALLS[i];
    return null;
  }
  function phoneById(id) {
    for (var i = 0; i < PHONE_WALLS.length; i++)
      for (var j = 0; j < PHONE_WALLS[i].phones.length; j++)
        if (PHONE_WALLS[i].phones[j].id === id) return PHONE_WALLS[i].phones[j];
    return null;
  }
  // 是否在电话墙边（服务端打电话校验与前端按钮共用）
  function nearPhoneWall(w, x, y) {
    return !!w && x >= w.x - 110 && x <= w.x + w.w + 110 &&
           y >= w.y - 80 && y <= w.y + w.h + 130;
  }

  // 大门石柱 + 雕像基座 + 乒乓球台 + 绿化带 + 铁栅栏碰撞（小矩形，玩家可绕行）
  var EXTRA_COLLIDERS = GARDEN.beds.map(function (b) { return { x:b.x, y:b.y, w:b.w, h:b.h }; }) // 大花园花丛碰撞(花丛间草地可走, 园内无道)
   .concat(WATER_PIPES.segments.map(function (s) { // 水管排水槽薄碰撞(东侧通道可走)
     return { x:WATER_PIPES.x, y:s.y, w:WATER_PIPES.w, h:s.h }; }))
   .concat(TT_TABLES.map(function (t) { return { x:t.x, y:t.y, w:t.w, h:t.h }; }))
   .concat(GREENBELT.segments)
   .concat(FENCE.segments)
   .concat(LAB_FENCE.segments) // teach-2西缘栅栏碰撞(整排一整条, 只最下面门洞无碰撞常开)
   .concat(PHONE_BOOTHS.map(function (b) { return { x:b.x, y:b.y, w:b.w, h:b.h }; })) // 电话亭小碰撞
   .concat(PHONE_WALLS.map(function (w) { return { x:w.x, y:w.y, w:w.w, h:w.h }; }))
   .concat([{ x:AUTHOR_NPC.x - 15, y:AUTHOR_NPC.y - 12, w:30, h:24 }]); // 作者NPC小碰撞

  function colliders() {
    // 车棚是敞开塑料顶棚: 整棚不挡人, 只挡支撑柱
    var pillars = [];
    BUILDINGS.filter(function (b) { return b.special === 'shed'; }).forEach(function (b) {
      var n = Math.max(2, Math.round(b.w / 150));
      for (var i = 0; i <= n; i++) {
        var px = b.x + 8 + (b.w - 16) * i / n;
        pillars.push({ x:px - 5, y:b.y + 6, w:10, h:10 });
        pillars.push({ x:px - 5, y:b.y + b.h - 16, w:10, h:10 });
      }
    });
    var rects = [];
    BUILDINGS.filter(function (b) { return b.special !== 'shed'; }).forEach(function (b) {
      // L形医务室按真实轮廓两段碰撞, 拐角内侧空地可走
      (b.shapeRects || [b]).forEach(function (r) { rects.push({ x:r.x, y:r.y, w:r.w, h:r.h }); });
    });
    return rects.concat(pillars).concat(EXTRA_COLLIDERS);
  }
  // 圆（玩家）与矩形碰撞，r 为玩家半径；围墙内缩随 SCALE 放大
  var INSET = 56;
  function hits(x, y, r) {
    if (x < INSET + r || x > WORLD.w - INSET - r || y < WORLD.minY + INSET + r) return true;
    if (y > WORLD.minY + WORLD.h - INSET - r) return true;
    var cs = colliders();
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var nx = Math.max(c.x, Math.min(x, c.x + c.w));
      var ny = Math.max(c.y, Math.min(y, c.y + c.h));
      var dx = x - nx, dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  /* ---------- 建筑室内（数据驱动：布局配置表，前端绘制 + 服务端校验共用） ----------
     每栋可进入建筑南侧中部设门（连通长楼西段教学楼/东段宿舍楼各一扇门，
     两个独立场景）；室内为独立像素俯视场景，家具矩形即碰撞，
     座位点可坐/躺（一人一座，服务端占用校验），NPC 带轮换讲课/招呼气泡。 */
  var INTERIOR_TYPES = {
    classroom: { label:'教室', w:980, h:660, floor:'#dcc79e', floor2:'#d0b98c', wall:'#f4ecd6', accent:'#2e5d4b' },
    canteen:   { label:'食堂', w:1020, h:680, floor:'#e8ddc8', floor2:'#dccfb2', wall:'#f7efdc', accent:'#c0452f' },
    dorm8:     { label:'宿舍', w:900, h:620, floor:'#d8c2a0', floor2:'#cbb28c', wall:'#f2e8d2', accent:'#66788f' },
    market:    { label:'小卖部·眼镜店', w:940, h:640, floor:'#e3e8ea', floor2:'#d2dade', wall:'#eef4f2', accent:'#1f8a80' },
    lab:       { label:'实验室', w:940, h:640, floor:'#dfe6e2', floor2:'#ccd8d2', wall:'#eef3ee', accent:'#2e7d6b' },
    hall:      { label:'综合楼大厅', w:1020, h:660, floor:'#e9dfc6', floor2:'#dbcdaa', wall:'#f8f1de', accent:'#e8732a' },
    sports:    { label:'体育器材室', w:900, h:620, floor:'#d5d8d2', floor2:'#c2c7c0', wall:'#ecefe8', accent:'#7a8aa0' },
    'toilet-m': { label:'男厕所', w:800, h:580, floor:'#e2e8e6', floor2:'#cfdad6', wall:'#eef3f1', accent:'#3a6ea8' },
    'toilet-f': { label:'女厕所', w:800, h:580, floor:'#e8e4e6', floor2:'#d8ced2', wall:'#f3eef0', accent:'#c05a7a' },
    guard:     { label:'门岗警卫室', w:680, h:520, floor:'#dcc7a4', floor2:'#cdb48e', wall:'#f2e8d2', accent:'#a8432f' },
    // 东南L楼连通室内: 西教室+东医务室同一scene, 隔断走廊门洞互通, 双室外门
    'teach-clinic': { label:'教学楼·医务室', w:1480, h:700, floor:'#dcc79e', floor2:'#d0b98c', wall:'#f4ecd6', accent:'#a6533d' }
  };  function buildInterior(type) {
    var t = INTERIOR_TYPES[type];
    var L = { type:type, label:t.label, w:t.w, h:t.h, floor:t.floor, floor2:t.floor2,
      wall:t.wall, accent:t.accent, furniture:[], seats:[], npcs:[],
      spawn:{ x:t.w / 2, y:t.h - 78 }, exit:{ x:t.w / 2, y:t.h - 36, r:125 } };
    function F(kind, x, y, w, h, o) {
      var f = { kind:kind, x:x, y:y, w:w, h:h };
      if (o) for (var k in o) f[k] = o[k];
      L.furniture.push(f); return f;
    }
    function Seat(id, x, y, pose, action, label, dir, sx, sy) {
      L.seats.push({ id:id, x:x, y:y, pose:pose, action:action, label:label,
                     dir:dir, standX:sx, standY:sy });
    }
    function NPC(x, y, name, role, lines) { L.npcs.push({ x:x, y:y, name:name, role:role, lines:lines }); }
    var i, j, cx, cy;
    if (type === 'classroom') {
      F('blackboard', 240, 30, 500, 92, { collide:false });
      F('lectern', 430, 140, 120, 52);
      NPC(392, 168, '老师', 'teacher',
        ['同学们，翻开课本第 42 页', '这道题谁来回答一下？', '注意听讲，记好笔记', '下课前我们小测一下']);
      F('flag', 90, 36, 90, 60, { collide:false });
      F('poster', 800, 36, 90, 60, { collide:false, text:'好好学习' });
      var cols = [170, 400, 630, 850], rows = [248, 348, 448, 548];
      rows.forEach(function (ry, r) { cols.forEach(function (ccx, c) {
        F('desk', ccx - 62, ry - 24, 124, 48);
        Seat('desk-' + r + '-' + c, ccx, ry + 44, 'sit', 'listen', '坐下听课', 'up', ccx + (c === 3 ? -86 : 86), ry + 44);
      }); });
    } else if (type === 'canteen') {
      F('counter', 90, 78, 840, 86, { windows:4 });
      NPC(330, 66, '打饭阿姨', 'aunt', ['同学，吃点什么？', '今天的红烧肉不错', '米饭不够可以再加', '小心烫，慢慢吃']);
      NPC(690, 66, '打饭阿姨', 'aunt', ['这边排队打饭啦', '青菜也要吃一点哦', '汤在那边，自己盛']);
      [215, 510, 805].forEach(function (tcx, c) { [312, 492].forEach(function (tcy, r) {
        F('table', tcx - 88, tcy - 40, 176, 80);
        Seat('eat-' + r + '-' + c + 'n', tcx, tcy - 66, 'sit', 'eat', '坐下吃饭', 'down', tcx - 88, tcy - 82);
        Seat('eat-' + r + '-' + c + 's', tcx, tcy + 66, 'sit', 'eat', '坐下吃饭', 'up', tcx + 88, tcy + 82);
      }); });
    } else if (type === 'dorm8') {
      // 学生宿舍：一间4个上下铺，共8个床位（上/下铺都可躺）
      F('wardrobe', 330, 34, 240, 56);
      [140, 330].forEach(function (by, r) {
        F('bunk', 52, by, 176, 92);
        Seat('bed-l' + r + '-upper', 185, by + 24, 'lie', 'rest', '躺下休息（上铺）', 'right', 266, by + 24);
        Seat('bed-l' + r + '-lower', 185, by + 68, 'lie', 'rest', '躺下休息（下铺）', 'right', 266, by + 68);
        F('bunk', 672, by, 176, 92);
        Seat('bed-r' + r + '-upper', 715, by + 24, 'lie', 'rest', '躺下休息（上铺）', 'left', 634, by + 24);
        Seat('bed-r' + r + '-lower', 715, by + 68, 'lie', 'rest', '躺下休息（下铺）', 'left', 634, by + 68);
      });
      F('desk', 370, 470, 160, 56);
      Seat('dorm-desk', 450, 552, 'sit', 'study', '坐下写作业', 'up', 532, 552);
    } else if (type === 'market') {
      // 一栋房子两家店：左小卖部、右眼镜店，中间隔断留门洞互通，南边共用入口
      F('shopsign', 70, 36, 320, 62, { collide:false, text:'小卖部', shop:'market' });
      F('shopsign', 550, 36, 320, 62, { collide:false, text:'眼镜店', shop:'glasses' });
      F('partition', 458, 110, 24, 170);   // 隔断北段
      F('partition', 458, 370, 24, 140);   // 隔断南段（中间 y280-370 为门洞）
      // 左：小卖部（冰箱、零食/饮料货架、货箱、柜台+收银员）
      F('fridge', 56, 120, 110, 70);
      F('shelf', 190, 120, 240, 52, { goods:'snack' });
      F('shelf', 70, 220, 360, 52, { goods:'snack' });
      F('shelf', 70, 330, 360, 52, { goods:'drink' });
      F('crates', 70, 440, 130, 62);
      F('counter', 220, 470, 210, 58);
      NPC(325, 452, '收银员', 'cashier', ['欢迎光临', '结账请到这边', '新到的面包在货架上']);
      // 右：眼镜店（墙面镜框陈列、展示柜、验光台+视力表、试戴镜+长椅、店员）
      F('framewall', 540, 120, 330, 56);
      F('glasscase', 540, 230, 330, 58);
      NPC(705, 214, '眼镜店员', 'optician', ['欢迎光临眼镜店', '镜框都在展示柜里，慢慢挑', '验光免费，坐下测一下', '试戴去镜子那边看看']);
      F('desk', 540, 360, 200, 56);        // 验光台
      Seat('eye-test', 640, 442, 'sit', 'rest', '坐下验光', 'up', 776, 442);
      F('eyechart', 796, 330, 88, 124, { collide:false }); // 视力表（东墙）
      F('mirror', 540, 470, 180, 44, { collide:false });   // 试戴镜
      F('bench', 756, 470, 130, 44);
      Seat('eye-try', 821, 540, 'sit', 'rest', '坐下试戴眼镜', 'up', 821, 572);
    } else if (type === 'lab') {
      // 实验楼室内=实验室：黑板讲台、仪器柜、实验台（带水槽）、坐下做实验
      F('blackboard', 300, 28, 340, 84, { collide:false });
      F('lectern', 430, 128, 120, 50);
      NPC(392, 156, '实验老师', 'teacher',
        ['实验前先看清步骤', '酒精灯用完记得盖灭', '试管要倾斜着加热', '做完实验把仪器归位']);
      F('cabinet', 56, 40, 190, 64);   // 仪器柜
      F('cabinet', 694, 40, 190, 64);
      F('poster', 84, 128, 130, 52, { collide:false, text:'规范操作' });
      F('poster', 726, 128, 130, 52, { collide:false, text:'安全第一' });
      [90, 570].forEach(function (bx, c) { [210, 326, 442].forEach(function (by, r) {
        F('labbench', bx, by, 280, 64);
        Seat('lab-' + r + '-' + c + 'a', bx + 72, by + 90, 'sit', 'experiment', '坐下做实验', 'up', bx + 72, by + 94);
        Seat('lab-' + r + '-' + c + 'b', bx + 208, by + 90, 'sit', 'experiment', '坐下做实验', 'up', bx + 208, by + 94);
      }); });
    } else if (type === 'hall') {
      F('slogan', 210, 30, 600, 84, { collide:false, text:'深州市旧州中学' });
      F('notice', 70, 150, 210, 110, { collide:false });
      F('notice', 740, 150, 210, 110, { collide:false });
      F('stairs', 820, 330, 150, 240);
      F('desk', 64, 292, 156, 56);        // 值班办公桌
      F('cabinet', 64, 382, 156, 58);     // 文件柜
      NPC(142, 274, '值班老师', 'teacher', ['同学，有事吗？', '公告栏在墙上，仔细看', '综合楼里轻声慢步']);
      F('plant', 664, 470, 52, 64);
      [330, 510].forEach(function (bx, c) { [360, 480].forEach(function (by, r) {
        F('bench', bx - 95, by - 24, 190, 48);
        Seat('hall-bench-' + r + '-' + c, bx, by + 48, 'sit', 'rest', '坐下休息', 'up', bx + 84, by + 76);
      }); });
    } else if (type === 'sports') {
      F('locker', 90, 40, 720, 62);
      F('rack', 60, 190, 190, 110, { balls:'basket' });
      F('rack', 60, 350, 190, 110, { balls:'football' });
      F('rack', 650, 190, 190, 110, { balls:'racket' });
      F('mat', 330, 230, 240, 150, { collide:false });
      [300, 450].forEach(function (by, r) {
        F('bench', 620, by, 230, 46);
        Seat('equip-bench-' + r, 735, by + 70, 'sit', 'rest', '坐下换鞋', 'up', 735, by + 104);
      });
      F('crates', 330, 442, 240, 62);
    } else if (type === 'toilet-m' || type === 'toilet-f') {
      var male = type === 'toilet-m';
      if (male) {
        for (i = 0; i < 4; i++) F('stall', 56 + i * 132, 56, 116, 150);
        for (i = 0; i < 4; i++) F('urinal', 612, 66 + i * 92, 104, 72);
      } else {
        for (i = 0; i < 6; i++) F('stall', 48 + i * 120, 56, 106, 150);
      }
      for (i = 0; i < 4; i++) F('sink', 120 + i * 150, 452, 104, 58);
      F('mirror', 120, 396, 554, 40, { collide:false });
      F('poster', 315, 280, 170, 50, { collide:false, text: male ? '男厕所' : '女厕所' });
    } else if (type === 'teach-clinic') {
      // L楼连在一起: 西边教室(教学楼主体) + 东边医务室(拐角段一层),
      // 中间隔断留走廊门洞(y290-410)互通; 双室外门同scene, 各自spawn/exit
      L.spawn = { x:460, y:622 }; L.exit = { x:460, y:664, r:125 };
      L.exits = [
        { x:460, y:664, r:125, doorX:3100, doorY:2330, label:'教学楼' },
        { x:1200, y:664, r:125, doorX:3420, doorY:2480, label:'医务室' }
      ];
      // 分区地坪(不碰撞): 教室暖色 / 走廊 / 医务室浅绿
      F('zonefloor', 36, 36, 860, 628, { collide:false, color:'rgba(220,199,158,.55)' });
      F('zonefloor', 920, 36, 524, 628, { collide:false, color:'rgba(214,232,224,.75)' });
      F('zonefloor', 896, 290, 24, 120, { collide:false, color:'rgba(190,170,140,.9)' });
      // 西: 教室
      F('poster', 90, 36, 90, 60, { collide:false, text:'教室' });
      F('blackboard', 220, 30, 480, 92, { collide:false });
      F('lectern', 400, 140, 120, 52);
      NPC(362, 168, '老师', 'teacher',
        ['同学们，翻开课本第 42 页', '这道题谁来回答一下？', '注意听讲，记好笔记', '下课前我们小测一下']);
      F('flag', 760, 36, 90, 60, { collide:false });
      [150, 370, 590, 790].forEach(function (ccx, c) {
        [248, 348, 448, 548].forEach(function (ry, r) {
          F('desk', ccx - 62, ry - 24, 124, 48);
          Seat('desk-' + r + '-' + c, ccx, ry + 44, 'sit', 'listen', '坐下听课', 'up',
               ccx + (c === 3 ? -86 : 86), ry + 44);
        });
      });
      // 中间隔断 + 走廊门洞(门洞上方挂牌, 两侧可走通)
      F('partition', 896, 110, 24, 180);
      F('partition', 896, 410, 24, 210);
      F('poster', 828, 196, 160, 50, { collide:false, text:'走廊 → 医务室' });
      F('poster', 936, 196, 160, 50, { collide:false, text:'← 教室' });
      // 东: 医务室(诊桌+校医、诊床可躺、等候椅可坐、药柜、洗手池)
      F('poster', 1020, 36, 240, 62, { collide:false, text:'✚ 医务室' });
      F('desk', 980, 140, 180, 56);
      NPC(1070, 122, '校医', 'doctor',
        ['同学，哪里不舒服？', '先量个体温吧', '多喝热水，注意休息', '不舒服就躺诊床上歇会儿']);
      F('sink', 1200, 128, 104, 58);
      F('medicine', 1300, 60, 140, 64);
      F('medicine', 1300, 156, 140, 64);
      [260, 392].forEach(function (by, r) {
        F('bed', 960, by, 190, 82);
        Seat('clinic-bed-' + r, 1100, by + 41, 'lie', 'rest', '躺下休息', 'right', 1182, by + 41);
      });
      [292, 424].forEach(function (by, r) {
        F('bench', 1200, by, 190, 46);
        Seat('clinic-wait-' + r, 1295, by + 72, 'sit', 'rest', '坐下等候', 'up', 1295, by + 96);
      });
      F('bench', 1200, 540, 190, 46);
      Seat('clinic-rest-bench', 1295, 612, 'sit', 'rest', '坐下休息', 'up', 1295, 640);
    } else if (type === 'guard') {
      F('desk', 240, 190, 200, 60);
      Seat('guard-chair', 340, 276, 'sit', 'rest', '坐下值班', 'up', 424, 276);
      NPC(452, 218, '门卫大爷', 'guard', ['同学，出入要登记', '放学路上注意安全', '旧州中学欢迎你']);
      F('cabinet', 60, 50, 170, 62);
      F('bed', 60, 330, 190, 82);
      Seat('guard-bed', 200, 371, 'lie', 'rest', '躺下休息', 'right', 282, 371);
    }
    return L;
  }
  var INTERIORS = {};
  Object.keys(INTERIOR_TYPES).forEach(function (k) { INTERIORS[k] = buildInterior(k); });
  // 建筑 -> 室内类型
  function interiorTypeOf(id) {
    // 只有真实建筑可进入；校门/车棚是室外设施，无室内入口（打水水管不是建筑）
    return { 'dorm-a':'dorm8', 'dorm-b':'dorm8', 'junior-dorm':'dorm8',
      'teach-junior':'classroom', 'teach-1':'classroom', 'teach-2':'classroom', 'teach-3':'classroom',
      canteen:'canteen', market:'market', lab:'lab', main:'hall',
      'sports-equip':'sports', 'guard-room':'guard', 'teach-se':'classroom' }[id] || null;
  }
  // 可进入建筑的门（南侧；宿舍楼左右双门进同一室内，其余南侧中部单门）
  var ENTRANCES = [];
  BUILDINGS.forEach(function (b) {
    if (b.special === 'stone' || b.special === 'flagstage' || b.special === 'wall') return;
    if (b.id === 'wc-south') {
      // 厕所：男女入口朝南（南立面西段男厕、东段女厕），场景互不相通
      ENTRANCES.push({ id:b.id + '-male', building:b.id, label:'男厕所', type:'toilet-m',
        doorX: Math.round(b.x + b.w * 0.27), doorY: b.y + b.h, side:'south', sign:'男' });
      ENTRANCES.push({ id:b.id + '-female', building:b.id, label:'女厕所', type:'toilet-f',
        doorX: Math.round(b.x + b.w * 0.73), doorY: b.y + b.h, side:'south', sign:'女' });
      return;
    }
    var type = interiorTypeOf(b.id);
    if (!type) return;
    if (type === 'dorm8') {
      // 宿舍楼都是两个门(用户2026-12-26红圈): 南立面约1/4、3/4处各一门,
      // 中间原单门去掉; 两门 scene 同为建筑id, 进同一宿舍室内,
      // 出口按进入时站位(returnX/Y)回到所用门前
      [0.25, 0.75].forEach(function (fx, i) {
        ENTRANCES.push({ id:b.id + (i ? '-east' : '-west'), building:b.id, scene:b.id,
          label:b.label, type:type,
          doorX: Math.round(b.x + b.w * fx), doorY: b.y + b.h });
      });
      return;
    }
    if (b.id === 'teach-se') {
      // L楼两层教学楼: 教学楼门在长条主体南立面西段朝门前走廊, 进教室;
      // 只有拐过去那一小段(东端南拐)第一层是医务室: 医务室门开在拐角段
      // 南立面朝车棚南侧空地(西立面贴车棚只剩40px), 进诊室。
      // 连在一起: 两门同一scene/同一连通室内(teach-clinic), 教室与医务室
      // 隔断走廊门洞互通; 各门spawn在对应分区, 出口回各自门前
      ENTRANCES.push({ id:b.id, building:b.id, scene:b.id, label:'教学楼', type:'teach-clinic',
        doorX:3100, doorY:2330, spawnX:460, spawnY:622 });
      ENTRANCES.push({ id:'clinic', building:b.id, scene:b.id, label:'医务室', type:'teach-clinic',
        doorX:3420, doorY:2480, spawnX:1200, spawnY:622 });
      return;
    }
    ENTRANCES.push({ id:b.id, building:b.id,
      label: b.id === 'market' ? '小卖部·眼镜店' : b.label, type:type,
      doorX: Math.round(b.x + b.w / 2), doorY: b.y + b.h });
  });
  function entranceById(id) {
    for (var i = 0; i < ENTRANCES.length; i++) if (ENTRANCES[i].id === id || ENTRANCES[i].scene === id) return ENTRANCES[i];
    return null;
  }
  // 室内碰撞：墙内缩 + 家具矩形（collide:false 的装饰除外）
  function interiorHits(scene, x, y, r) {
    var ent = entranceById(scene);
    var L = ent ? INTERIORS[ent.type] : INTERIORS[scene];
    if (!L) return true;
    if (x < 36 + r || x > L.w - 36 - r || y < 36 + r || y > L.h - 30 - r) return true;
    for (var i = 0; i < L.furniture.length; i++) {
      var f = L.furniture[i];
      if (f.collide === false) continue;
      var nx = Math.max(f.x, Math.min(x, f.x + f.w));
      var ny = Math.max(f.y, Math.min(y, f.y + f.h));
      var dx = x - nx, dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  /* 打卡寻宝：6 个打卡点（集齐解锁称号「校园打卡达人」），radius 内可打卡 */
  var CHECKINS = []; // 本校暂不做打卡玩法
  function checkinById(id) {
    for (var i = 0; i < CHECKINS.length; i++) if (CHECKINS[i].id === id) return CHECKINS[i];
    return null;
  }

  /* 网红拍照打卡点：地面相机标记站位 (x,y) + 自动构图中心 (focusX,focusY)。
     与上面的寻宝打卡分开计数；站在 radius 内出现「📸 打卡拍照」，
     拍照时镜头自动拉到构图中心，成片带边框贴纸，可保存发抖音/朋友圈。
     frameW 为构图希望纳入的画面宽度（世界像素），越大镜头拉得越远。 */
  var PHOTO_SPOTS = []; // 本校暂不做拍照打卡玩法
  function photoSpotById(id) {
    for (var i = 0; i < PHOTO_SPOTS.length; i++) if (PHOTO_SPOTS[i].id === id) return PHOTO_SPOTS[i];
    return null;
  }

  return { SCALE:SCALE, WORLD:WORLD, SPAWN:SPAWN, WALL:WALL, AUTHOR_NPC:AUTHOR_NPC, BUILDINGS:BUILDINGS,
           CHECKINS:CHECKINS, checkinById:checkinById,
           PHOTO_SPOTS:PHOTO_SPOTS, photoSpotById:photoSpotById,
           TRACK_GATE:TRACK_GATE, TRACK_PATH:TRACK_PATH, GARDEN:GARDEN, AVENUE:AVENUE, WATER_PIPES:WATER_PIPES, WEST_ROAD:WEST_ROAD, LAB_FENCE:LAB_FENCE, PHONE_BOOTHS:PHONE_BOOTHS, ROADS:ROADS, NOTICE_BOARDS:NOTICE_BOARDS, LAMPS:LAMPS, STATUE:STATUE, MEMORIAL_WALL:MEMORIAL_WALL, GAOKAO_SIGN:GAOKAO_SIGN, FRUIT_STALLS:FRUIT_STALLS, TRACK:TRACK, TRACK_FLAG:TRACK_FLAG, COURTS:COURTS, TT_TABLES:TT_TABLES,
           GREENBELT:GREENBELT, FENCE:FENCE, PHONE_WALLS:PHONE_WALLS,
           phoneWallById:phoneWallById, phoneById:phoneById, nearPhoneWall:nearPhoneWall, BASKETBALL:BASKETBALL, BADMINTON:BADMINTON,
           ZONES:ZONES, zoneById:zoneById, nearZone:nearZone, zoneSpot:zoneSpot,
           colliders:colliders, hits:hits,
           INTERIORS:INTERIORS, ENTRANCES:ENTRANCES,
           entranceById:entranceById, interiorHits:interiorHits };
});
