// v3 saves without a variant keep their original tasks in content-points.js.
// New attempts use fixed cases. The case, choice order and assessment are
// reproducible from the journal, independent of the clock and the main wallet.
function requireVariant(variant) {
  if (!Number.isSafeInteger(variant) || variant < 1) throw new Error('確認課題を開き直そう。');
  return (variant - 1) % 3;
}

const yen = n => n.toLocaleString('ja-JP') + '円';
const choice = (value, label) => ({ value, label });
function choose(field, fieldLabel, value, choices, why, extra = {}) {
  return { type: 'select', field, fieldLabel, value, choices, why,
    instruction: `「${fieldLabel}」を選ぼう。`, label: '選んだ内容で決める', ...extra };
}
function enter(field, fieldLabel, value, why, extra = {}) {
  return { type: 'input', field, fieldLabel, value, why, inputMode: typeof value === 'number' ? 'decimal' : 'text',
    instruction: `「${fieldLabel}」を入力しよう。`, label: '入力を確かめる', ...extra };
}
function press(field, label, details, extra = {}) {
  return { field, type: 'tap', label, instruction: `「${label}」を押そう。`, value: true, details, ...extra };
}

function exercise(domain, indices, title, instruction, details, actions, hints, explanation) {
  const objectiveEvidence = indices.map(objectiveIndex => ({ domain, objectiveIndex }));
  return { title, instruction, details, actions, hints, explanation, domain,
    objectiveIndex: indices[0], objectiveEvidence, independentSnapshot: true };
}
function numberTasks(prefix, tasks, round) {
  return tasks.map((task, i) => {
    const id = `${prefix}-${i + 1}`;
    const actions = task.actions.map((source, j) => {
      const action = { ...source, id: `${id}-a${j + 1}` };
      // Stable rotation, never an index comparison. The same field changes
      // position on a new attempt even if the options happen to be unchanged.
      if (action.choices) {
        const shift = (round + i + j + 1) % action.choices.length;
        action.choices = [...source.choices.slice(shift), ...source.choices.slice(0, shift)];
      }
      return action;
    });
    return { ...task, id, actions };
  });
}

export function getPointsReview(q, variant) {
  if (variant == null) return q.reviewVariant;
  const round = requireVariant(variant);
  const cases = reviewCases(q.id, round);
  const id = `RV-${q.id}-V${variant}`;
  return { id, title: `${q.title}　別の条件で確認`, independentSnapshot: true, questReward: 0, stepReward: 0,
    initialSnapshot: { scenarioId: id, clipboard: '', eventLog: [] },
    tasks: numberTasks(id, cases, round) };
}

export function getPointsBossTasks(id, variant) {
  const round = requireVariant(variant);
  const chapter = { 'CH-1': shopping, 'CH-2': banking, 'CH-3': foreignExchange, 'CH-4': market }[id];
  if (!chapter) throw new Error('この町の試練を開き直そう。');
  return numberTasks(`${id}-V${variant}`, chapter(round + 3), round + 3);
}

const normalized = value => String(value ?? '').normalize('NFKC').trim();

// Match the inspection facts, not the spelling or punctuation of the sample.
// Keep a wrong side, another corner or a denial from passing by keyword alone.
export function validateScratchDescription(expected, value) {
  if (typeof value !== 'string' || value.length > 200) throw new Error('写真の面、傷の位置、大きさを短く書こう。');
  const text = normalized(value)
    .replace(/[\s、。，,「」()・！!]/g, '')
    .replaceAll('うら', '裏').replaceAll('おもて', '表')
    .replaceAll('ひだり', '左').replaceAll('みぎ', '右').replaceAll('うえ', '上').replaceAll('した側', '下')
    .replaceAll('キズ', '傷').replaceAll('きず', '傷').replaceAll('キヅ', '傷').replaceAll('ちいさ', '小さ');
  const side = expected.includes('裏') ? '裏' : '表';
  const corner = expected.match(/[左右][上下]/)?.[0];
  if (!text.includes(side) || text.includes(side === '裏' ? '表' : '裏'))
    throw new Error('カードの表と裏を見比べて、傷のある面だけを書こう。');
  const location = text.replace(/([左右])(の|側の?|寄りの?)?(上|下|した)/g, (_, x, mid, y) => x + (y === 'した' ? '下' : y));
  if (!corner || !location.includes(corner) || [...'左右上下'].some(c => !corner.includes(c) && location.includes(c)))
    throw new Error('傷の場所を見直そう。左右と上下の両方を、写真と同じ向きで書こう。');
  if (!text.includes('傷') || /傷.{0,8}(無[しい]|なし|ない|ません|なく|ナシ|ありませ)|無傷|美品|新品|状態良好|大き|深い|ひどい|目立つ|破れ|折れ/.test(text))
    throw new Error('写真には小さな傷があるよ。傷がない、または大きいと読める表現は直そう。');
  if (!/小さ|小傷|小さい|細か|細い|微細|わずか|僅か|薄い|軽い|軽微|少し|少々|目立たない/.test(text))
    throw new Error('傷の大きさも伝わるように書き足そう。');
  const marks=text.replaceAll('ひとつ','1つ').replaceAll('一つ','1つ').replaceAll('一か所','1か所');
  if(/(?:[02-9]|\d{2,}|[二三四五六七八九十]|ふた|みっ|よっ|いく)(?:つ|か所|箇所|個|本|点)|複数|いくつか|たくさん/.test(marks))
    throw new Error('写真にある傷の数を見直そう。カードの枚数とは別に数えてね。');
  const count = normalized(expected).match(/\d+枚/)?.[0];
  if (count && text.replace('三枚', '3枚').match(/\d+枚/g)?.join('') !== count) throw new Error('セットの枚数も確かめて書こう。');
}

export function validatePointsAction(action, value, snapshot) {
  if (action.field === 'description') return validateScratchDescription(action.value, value);
  if (action.type === 'tap') {
    if (value !== true) throw new Error('いま開いている画面の操作を確かめよう。');
    return;
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('欄を空にせず、もう一度確かめよう。');
  let comparable = normalized(value);
  if (!comparable) throw new Error(`「${action.fieldLabel}」を空にせず、もう一度確かめよう。`);
  if (action.paste && (!snapshot?.clipboard || value !== snapshot.clipboard))
    throw new Error('この確認課題のメールでコピーしてから貼り付けよう。');
  if (typeof action.value === 'number') {
    comparable = comparable.replace('−', '-');
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,6})?$/.test(comparable))
      throw new Error(`「${action.fieldLabel}」は単位を付けずに数字で入れよう。`);
    comparable = Number(comparable.replaceAll(',', ''));
  }
  if (comparable !== action.value) {
    const specific = action.mistakes?.find(([answer]) => answer === comparable)?.[1];
    throw new Error(specific ?? action.why);
  }
}

export function applyPointsAction(snapshot, action, value) {
  validatePointsAction(action, value, snapshot);
  const log = snapshot.eventLog ??= [];
  if (log.includes(action.id)) throw new Error('その操作は済んでいるよ。今の画面を確かめよう。');
  Object.assign(snapshot, action.effect);
  log.push(action.id);
}

function reviewCases(id, round) {
  // Only the listed actions are carried out. In particular, no transfer skill
  // is implied by a sum and no app navigation is inferred from a shopping link.
  switch (id) {
    case 'PR-01': return [message(round, false)];
    case 'PO-01': return [message(round, true)];
    case 'PO-02': return [shopping(round)[0]];
    case 'PO-03': return shopping(round).slice(1, 3);
    case 'PO-04': return [receiptMail(round), shopping(round, true)[3]];
    case 'PO-05': return [shopping((round + 1) % 3)[3]];
    case 'PO-06': return [shopping(round)[4]];
    case 'BK-01': return [banking(round)[0]];
    case 'BK-02': return banking(round).slice(1, 3);
    case 'BK-02-R': return [portrait(round)];
    case 'TR-01': return banking(round).slice(3);
    case 'FX-01': return foreignExchange(round).slice(0, 3);
    case 'FX-02': return [foreignExchange(round)[3]];
    case 'FX-02-S': return [foreignExchange(round, true)[1], foreignExchange(round, true)[3]];
    case 'FX-03': return [foreignExchange(round)[4]];
    case 'TC-01': return [market(round)[0], market(round)[2]];
    case 'TC-02': {
      const tasks = market(round);
      return [tasks[1], tasks[3], tasks[4]];
    }
    default: throw new Error('この依頼の確認課題を開き直そう。');
  }
}

function message(i, register) {
  const code = register ? ['735921', '428157', '074826'][i] : ['たしかめよう', 'ゆっくり進もう', '小さな一歩'][i];
  const subject = register ? 'コツコツモール　会員登録' : 'ミナ　明日の配達';
  const time = ['9時', '11時', '14時'][i];
  const field = register ? 'code' : 'phrase';
  const word = register ? '確認コード' : '合言葉';
  const destination = register ? 'ブラウザー' : 'メモ';
  return exercise('smartphone', register ? [2, 3] : [1], register ? '登録に使うメール' : 'ミナからの新しい手紙',
    register ? '会員登録を始めたページに、届いたコードを持ち帰ろう。' : '明日の配達メモにある古い合言葉を直して、保存しよう。',
    [`今日の${time}に「${subject}」が届いたよ。`], [
      choose('mailId', '受信箱のメール', 'today', [
        choice('today', `今日 ${time}　${subject}`), choice('old', `昨日 ${time}　${subject}`),
        choice('news', `今日 ${time}　商店街のお知らせ`)], '同じ件名でも前のメールは使えないよ。届いた日付と件名の両方を見よう。',
        { label: 'メールを開く', effect: { activeApp: 'mail', openedMail: subject } }),
      press('copy', `${word}をコピー`, [`${subject} ／ ${word}は「${code}」です。`], { effect: { clipboard: code } }),
      choose('app', '最近使ったアプリ', destination, ['メモ', 'ブラウザー', 'メール'].map(name => choice(name, name)),
        register?'会員登録を始めたページは、どのアプリにあるかな？':'明日の配達メモは、どのアプリにあるかな？', { label: 'このアプリに戻る', details: [`${word}をコピーしたよ。`], effect: { activeApp: destination } }),
      register
        ? choose('tab', 'ブラウザーのタブ', 'account', [choice('account', 'モールの会員登録'), choice('shop', '通販のカート'), choice('news', 'モールのお知らせ')],
          '同じモールのページでも用事は別だよ。登録を始めたタブを探そう。', { label: 'タブを開く', effect: { activeTab: 'account' } })
        : choose('note', '書き直す欄', 'phrase', [choice('address', '配達先の家'), choice('phrase', '合言葉'), choice('name', '届ける人')],
          '配達先や名前はそのままだよ。ミナが送り直したのは何かな？', { label: '欄を開く', details: ['明日の配達 ／ 合言葉「一歩ずつ」'], effect: { focusedField: 'phrase' } }),
      enter(field, word, code, 'コピーしたメールの内容を確かめよう。', {
        instruction: 'コピーした内容をこの欄に移そう。', label: `${word}を貼り付け`, paste: true, effect: { [field]: code } }),
      press(register ? 'verify' : 'save', register ? 'このコードで認証' : 'メモを保存', [`入力した${word}「${code}」`], {
        effect: register ? { verified: true } : { saved: true } }),
    ], [
      `新しく届いた${word}を、元の画面に届けよう。`,
      '受信箱の日付と件名を見よう。コピーの後は最近使ったアプリの一覧に戻るよ。',
      `今日の手紙を開いてコピーし、${destination}の${register ? '会員登録のタブ' : '合言葉の欄'}に貼り付けて、${register ? '認証' : '保存'}しよう。`,
    ], register ? '今日の確認コードを、登録を始めたタブに貼り付けて認証できたよ。' : `ミナの手紙から「${code}」をメモに写したよ。保存したから、明日の配達でも読み返せるね。`);
}

function receiptMail(i) {
  const order = ['M-731', 'M-624', 'M-825'][i];
  return exercise('smartphone', [3, 4], '消した通知の行き先', 'メールの履歴から注文を探し、店の購入履歴まで戻ろう。',
    [`ハルの注文は ${order}。通知は閉じてしまったよ。`], [
      choose('mailId', '受信履歴', order, [choice(order, `注文控え ${order}`), choice('old', '注文控え M-521'), choice('ad', '新商品の案内')],
        '注文控えの番号をハルのメモと比べよう。', { label: 'メールを開く', effect: { activeApp: 'mail', receiptMail: order } }),
      choose('app', '最近使ったアプリ', 'browser', [choice('browser', 'ブラウザー'), choice('mail', 'メール'), choice('memo', 'メモ')],
        '購入したお店はどのアプリにあるかな？', { label: 'このアプリに戻る', details: [`${order} の購入先はまいにちストアです。`], effect: { activeApp: 'browser' } }),
      choose('tab', 'ブラウザーのタブ', 'shop', [choice('shop', 'まいにちストア　購入履歴'), choice('mall', 'モール　ポイント通帳')],
        '買い物の記録とポイントの記録は別のページにあるよ。', { label: 'タブを開く', effect: { activeTab: 'shop' } }),
    ], ['通知を閉じた後でも元の注文を探せるよ。', '受信履歴の注文番号と、ブラウザーのタブ名を見よう。',
      '番号が合う注文控えを開こう。ブラウザーに戻り、買ったお店の購入履歴を選ぼう。'],
    `${order} はメールの受信履歴から見つかったね。購入した店のタブで注文をたどれたよ。`);
}

// Both exercises keep the original day, evidence and inquire actions and
// effects. Old journals store the order number, not its position or label.
function inquiry(shop, order, day, beforeDue) {
  const first = day + 1;
  const other = order.replace(/(\d)(\d)$/, '$2$1');
  if (beforeDue) {
    return exercise('points', [2, 3], `${shop}の注文控え`, 'ミナが通帳を開いたよ。いつまで待つか考えて、正しい控えを残そう。',
      [`注文 ${order} ／ 通帳を開いたのは${day}日目。まだ判定待ち。`,
        `承認予定は${day}日目まで。判定待ちが続いたら、翌日から問い合わせできるよ。`], [
        enter('day', '最初に問い合わせられる日（何日目）', first, '予定の最後の日も待つ期間に入るよ。次の日は何日目かな？'),
        choose('evidence', '通帳を開いた日にすること', order, [
          choice('other', `${other} の注文と案件条件を保存して待つ`),
          choice(order, `${order} の注文と案件条件を保存して待つ`),
          choice('product', `${order} の注文と案件条件をすぐ送る`)],
          '控えと通帳で注文番号の最後まで見比べよう。', { label: 'この対応に決める', effect: { savedOrder: order },
            mistakes: [['product', '通帳を開いたのは予定の最終日。もう連絡していい日かな？']] }),
        press('inquire', '控えを添えて問い合わせる', [`翌日の${first}日目になったよ。${order} はまだ判定待ち。注文と条件の控えは保存済み。`],
          { effect: { inquiry: order } }),
      ], ['期限内と期限を過ぎた後で、できることを分けよう。', '予定の最後の日と、通帳を開いた日を比べよう。番号の末尾にも注意してね。',
        '予定の最終日に1を足そう。それまでは同じ番号の控えを残し、翌日も判定待ちなら連絡しよう。'],
      `${day}日目は控えを保存して待ったね。${first}日目も判定待ちだったから、${order} の控えを送れたよ。`);
  }
  const today = day + 2;
  return exercise('points', [2, 3], `${shop}の三つの注文`, 'ミナの通帳に注文が3件あるよ。承認の遅れを調べてもらうのはどれかな？',
    [`今日は${today}日目。予定を過ぎても判定待ちなら、予定の翌日から問い合わせできるよ。`], [
      enter('day', '最初に問い合わせられる日（何日目）', first, '予定の最終日はまだ待つよ。その次の日を数えよう。',
        { details: [`まず、承認予定が${day}日目までの注文で考えよう。`] }),
      choose('evidence', '問い合わせに添える注文と案件条件', order, [
        choice('other', `${other}　${today}日目まで ／ 判定待ち`),
        choice(order, `${order}　${day}日目まで ／ 判定待ち`),
        choice('product', `${order.slice(0, 2)}512　${day}日目まで ／ 承認済み`)],
        '今日の日付、承認予定の最終日、通帳の状態を見比べよう。',
        { label: 'この注文の控えを保存', details: ['注文番号 ／ 承認予定 ／ 通帳の状態'], effect: { savedOrder: order },
          mistakes: [['other', '今日が予定の最後の日。まだ待つ期間に入っているよ。'], ['product', '予定日は過ぎたけれど、もう承認されているよ。']] }),
      press('inquire', '控えを添えて問い合わせる', [`保存済み　案件条件と注文 ${order} ／ 理由　承認予定を過ぎても判定待ち`],
        { effect: { inquiry: order } }),
    ], ['予定を過ぎていて、今も待っている注文を探そう。', '「まで」の日と今日の日付を比べて、通帳の状態も見よう。',
      '予定の最後の日に1を足そう。今日はもうその日を迎えていて、まだ判定待ちの注文の控えを送ろう。'],
    `${order} は${first}日目から連絡できるよ。控えを添えて送れたね。返事と承認の結果はこれからだよ。`);
}

function shopping(i, beforeDue = false) {
  const [a, b, c] = [
    [[500, 120], [780, 650], [640, 290]], [[850, 630], [620, 140], [720, 490]], [[690, 440], [900, 760], [530, 80]],
    [[760, 380], [980, 740], [610, 190]], [[800, 550], [670, 170], [970, 800]], [[720, 160], [890, 630], [610, 210]],
  ][i];
  const offers = [a, b, c].map(([reward, fee], k) => ({ id: 'ABC'[k], reward, fee, net: reward - fee }));
  const best = offers.reduce((x, y) => x.net > y.net ? x : y);
  // In the reviews A, B, C win in sequence. Reverse their starting order so
  // the regular rotation does not put every winner in the same slot.
  const offerChoices = offers.map(o => choice(o.id, `案件${o.id}`));
  if (i < 3) offerChoices.reverse();
  const [goods, coupon, shipping] = [
    [2900, 300, 200], [2700, 400, 150], [3500, 200, 450],
    [3200, 350, 250], [3800, 150, 300], [3000, 450, 180],
  ][i];
  const eligible = goods - coupon, payment = eligible + shipping;
  const shop = ['花屋', '文具店', 'パン屋', 'せっけん工房', '仕立屋', '茶屋'][i];
  const day = [7, 5, 12, 8, 14, 11][i], order = ['M-731', 'M-624', 'M-825', 'K-741', 'K-834', 'K-269'][i];
  const plan = [8, 4, 6, 12, 9, 18][i];
  const tickets = [
    { name: i < 3 ? '花' : '雲', days: [5, 6, 3, 7, 14, 20][i], amount: 450 },
    { name: i < 3 ? '星' : '森', days: [12, 20, 4, 15, 3, 10][i], amount: 420 },
    { name: i < 3 ? '月' : '海', days: [20, 2, 10, 10, 7, 14][i], amount: 400 },
  ];
  const ticket = tickets.find(t => t.days > plan);
  return [
    exercise('points', [0], `${shop}の三つの案件`, '同じ品を買うよ。追加で払う分を引いて、一番多く残る案件を探そう。',
      ['ここでは1Pを1円分として比べるよ。', ...offers.map(o => `${o.id}　${o.reward}P ／ 追加 ${yen(o.fee)}`)], [
        choose('offer', '使う案件', best.id, offerChoices, 'ポイントが高くても、追加で払う額が大きいと手元に残る分は減るよ。'),
        enter('netValue', '選んだ案件で残る額（円分）', best.net, '選んだ案件だけを見て、もらえるポイントから追加費用を一度引こう。',
          { details: [`選んだ案件　${best.id}`], mistakes: [[best.reward, 'それはもらえるポイントだね。追加で払う分も考えよう。']] }),
      ], ['同じ買い物でいくら残るかを比べよう。', '案件ごとに、ポイントと右の追加費用を一組で見よう。',
        'どの行もポイントから追加費用を引こう。一番大きい行を選び、引いた後の数を入れよう。'],
      offers.map(o => `${o.id} は ${o.reward} − ${o.fee} ＝ ${yen(o.net)}分`).join('、') + `。一番多く残るのは${best.id}だね。`),
    exercise('points', [], `${shop}の買い物かご`, 'ポイントの対象になる額と、実際に払う額を分けよう。',
      [`商品 ${yen(goods)} ／ 値引き ${yen(coupon)} ／ 送料 ${yen(shipping)}`, '案件の条件　値引き後の商品代が対象。送料は対象外。'], [
        enter('eligibleAmount', 'ポイントの対象額（円）', eligible, '値引き後の商品代を使うよ。送料は入れていないかな？',
          { mistakes: [[payment, '送料まで足したみたい。ポイントの対象は商品代だけだよ。'], [goods, '値引き券を使った分を引こう。']] }),
        enter('payment', 'お店に払う合計（円）', payment, '送料はポイントの対象外だけど、お店には払うよ。'),
      ], ['ポイントが付く部分と財布から出るお金を分けよう。', '買い物かごの「値引き」と「送料」の二つに注目しよう。',
        '商品代から値引きを引いて最初の欄へ。次の欄には、そこに送料を足した額を入れよう。'],
      `対象は ${goods} − ${coupon} ＝ ${yen(eligible)}。支払いは ${eligible} ＋ ${shipping} ＝ ${yen(payment)}だよ。`),
    exercise('points', [1], `${shop}の入口を探す`, '買い物かごはそのまま。注文の前に、足りない記録をそろえよう。',
      [`条件　${shop}の案件に参加し、その案件のリンクから店に入ること。`, '最初の記録　未参加 ／ お店を直接開いた ／ 注文前'], [
        choose('participated', '参加する案件', shop, [choice(shop, shop), choice('other', '靴屋'), choice('skip', '参加せず注文へ')],
          'ポイントを受け取るには、買い物をする店の案件への参加が必要だよ。', { label: '参加を記録する', effect: { joinedShop: shop } }),
        choose('via', '店への入口', 'offer', [choice('direct', `お気に入りの「${shop}へ」`), choice('ad', `広告メールの「${shop}へ」`), choice('offer', `参加した案件の「${shop}へ」`)],
          '同じ店でも、どの入口から来たかの記録が変わるよ。', { label: 'お店を開く', details: [`${shop}の案件に参加済み`], effect: { viaOffer: shop } }),
      ], ['注文の前に、参加とお店への道を確かめよう。', '案件の条件に書かれた店名と、入口の種類を見よう。',
        '買い物かごと同じ店の案件に参加し、その案件の中にある店へのリンクを開こう。'],
      `${shop}の案件に参加し、そこから店を開いたよ。これで対象額と経由の両方がそろったね。`),
    inquiry(shop, order, day, beforeDue),
    exercise('points', [4], `${shop}で使えるギフト`, '使う日まで有効なギフトのうち、金額が一番高いものを受け取ろう。',
      [`どれも400Pで交換。受け取ってから${plan}日後に使うよ。`, ...tickets.map(t => `${t.name}券　${yen(t.amount)}分 ／ 受取後${t.days}日間`)], [
        choose('target', '交換するギフト', ticket.name, [ticket, ...tickets.filter(t => t !== ticket)].map(t => choice(t.name, t.name + '券')), '期限が先に切れる券を外してから、使える額を比べよう。',
          { label: '交換を申し込む', effect: { ticket: ticket.name } }),
        choose('receipt', '確認する明細', ticket.name, [choice('request', `${ticket.name}券　申請済み`), choice('other', '旧ギフト　受取済み'), choice(ticket.name, `${ticket.name}券　受取済み`)],
          '申請だけでは手元に届いたか分からないよ。今回と同じ券の状態を見よう。', { label: '明細を開く', details: [`交換先　${ticket.name}券 ／ 新しい明細が届いたよ。`], effect: { receivedTicket: ticket.name } }),
      ], ['実際に買い物をする日に使えるか考えよう。', '使う日と各券の期限、交換後は明細の券名と状態を見よう。',
        '期限が短すぎる券を外し、残りで一番高い券を申し込もう。その券の受取済みの明細を開こう。'],
      `${ticket.name}券は${ticket.days}日間使えて${yen(ticket.amount)}分。受取済みの明細まで開けたね。`),
  ];
}

function portrait(i) {
  const problem = ['顔が暗くて輪郭が読めない', '顔の右側が枠から切れている', '人物が遠すぎてぼやけている'][i];
  return exercise('bankKyc', [3], 'ぼやけた教材写真', '練習用の人物を撮り直そう。実際のカメラは使わないよ。', [`前の画像　${problem}。`], [
    choose('placement', '人物の動かし方', 'fix', [choice('fix', ['明るい場所へ移す', '枠の中央へ戻す', '枠に合わせて近づける'][i]),
      choice('same', '位置を変えない'), choice('dark', '暗い隅に移す')], '前の写真で顔が読めなかった原因を直そう。', { label: '人物を動かす', effect: { aligned: true } }),
    press('retake', '練習写真を撮り直す', ['顔全体が明るい枠に入ったよ。'], { effect: { retaken: true } }),
    choose('quality', '残す画像', 'clear', [choice('old', `前の画像　${problem}`), choice('clear', '新しい画像　顔全体の輪郭が鮮明')],
      '輪郭が最後まで見えている画像を残そう。', { label: '写真を保存', effect: { acceptedPhoto: true } }),
  ], ['顔の形がはっきり分かるようにしよう。', '前の写真の明るさと、顔の位置を見よう。', '前の写真の問題を直して撮り直し、顔が鮮明な画像を保存しよう。'],
  '鮮明な画像を保存できたよ。前の口座申込には影響しないよ。');
}

function banking(i) {
  const [kana, wrong, branch, number, opening, amount, fee] = [
    ['ソラノ アオ', 'ソラノ アオイ', '雲 203', '7312054', 12500, 3900, 120],
    ['モリノ ミキ', 'モリノ ミク', '森 284', '6703219', 15000, 6400, 220],
    ['ツキノ ユウ', 'ツキノ ユイ', '月 318', '4621389', 18000, 5300, 150],
    ['ウミノ ナオ', 'ウミノ ナオミ', '浜 105', '3201759', 14600, 4800, 210],
    ['カゼノ ハナ', 'カゼノ ハル', '丘 147', '5941082', 19200, 7100, 170],
    ['ユキノ コウ', 'ユキノ ソウ', '雪 316', '3089461', 21500, 5800, 230],
  ][i];
  const room = 201 + i, address = `練習町1-2 星館${room}号室`, bank = i % 2 ? 'あさぎ銀行' : 'こはく銀行';
  const otherBank = i % 2 ? 'こはく銀行' : 'あさぎ銀行';
  const today = 10 + i, year = 2027 + i, debit = amount + fee, left = opening - debit;
  const destination = `${bank} ／ ${branch} ／ 普通 ${number} ／ ${kana}`;
  return [
    exercise('bankKyc', [0, 1], `星館${room}号室の申込`, '架空の成人のカードに合わせ、申込の2か所を直そう。',
      [`本人カード　${kana} ／ ${address}`, `下書き　${wrong} ／ 練習町1-2 星館`], [
        choose('kana', '氏名のカナ', kana, [choice(wrong, wrong), choice(kana, kana)], '名前の最後まで、一文字ずつ本人カードと比べよう。'),
        enter('room', '住所に足す部屋番号（数字）', room, '番地の後、建物の名前に続く数字を確かめよう。'),
      ], ['別の人あての口座にならないよう、申込を直そう。', '本人カードと下書きの、名前と住所の最後を比べよう。', 'カードと同じカナを選んで、星館の部屋番号だけを入れよう。'],
      `${kana} さんの住所は${room}号室まで必要だね。`),
    exercise('bankKyc', [2], `${bank}の書類選び`, '今日使える本人の練習書類を選び、この銀行の方法で進もう。',
      [`本人　${kana} ／ 教材の今日　${year}年4月${today}日`, `${bank}は練習カードのICと画面の人物を両方照合するよ。`], [
        choose('document', '練習免許証', `${year}-04-${today + 1}`, [
          choice(`${year}-04-${today - 1}`, `${kana} ／ ${year}年4月${today - 1}日まで`), choice(`${year}-04-${today + 1}`, `${kana} ／ ${year}年4月${today + 1}日まで`),
          choice(`${year + 2}-04-30`, `${wrong} ／ ${year + 2}年4月30日まで`)], '同じ名前でも期限切れのことがあるよ。名前と日付を両方見よう。'),
        choose('method', '本人確認の方法', 'both', [choice('photo', '写真の提出のみ'), choice('both', 'ICを読み取り、顔を合わせる'), choice('ic', 'IC読取のみ')],
          'この練習銀行で照合するものは二つあるよ。'),
      ], ['本人が今日使える書類と、銀行の方法を確かめよう。', 'カードの氏名、有効期限の年月日、銀行の案内を見よう。', '本人と名前が同じで、今日も有効な書類を選ぼう。案内の二つを含む方法で進もう。'],
      `${year}年4月${today + 1}日までの本人の書類が使えるね。方法を選んだだけで、顔の確認はまだだよ。`),
    exercise('bankKyc', [4], `${bank}からのお知らせ`, '口座が使えると分かるのはいつかな？',
      [`${today}日　申込受付 ／ ${today + 1}日　本人確認の資料を提出 ／ ${today + 3}日　審査が完了`], [
        choose('status', `${today + 2}日の状態`, 'pending', [choice('ready', '口座を使える'), choice('pending', '審査中'), choice('new', 'まだ申し込んでいない')],
          '資料を送った日と、銀行の審査が終わる日の間だよ。'),
        choose('notice', '利用開始を確かめる通知', String(today + 3), [choice(String(today + 1), `${today + 1}日　本人確認を受け付けました`), choice(String(today + 3), `${today + 3}日　審査で承認され、口座をご利用いただけます`), choice(String(today + 2), `${today + 2}日　審査を始めました`)],
          '受付だけで使えるとは限らないよ。審査の結果が届いているかな？', { label: '通知を開く', effect: { approvalRead: true } }),
      ], ['申し込んだ日と使える日を分けよう。', '指定された日が審査の前か後かを見よう。', 'その日の状態を選び、結果と利用開始の両方が分かる通知を開こう。'],
      `${today + 2}日は審査中。${today + 3}日の承認と利用開始のお知らせを開いて、初めて使えると分かったね。`),
    exercise('transfer', [0, 1], `${bank}の受取人`, '受取カードと違う振込先を直そう。全部、ゲーム内の架空の口座だよ。',
      [`受取カード　${destination}`, `下書きの名義　${wrong}`], [
        choose('branch', '銀行と支店', branch, [choice('other', `${otherBank} ／ ${branch}`), choice('wrong', `${bank} ／ 橋 205`), choice(branch, `${bank} ／ ${branch}`)],
          '同じ支店名があるよ。銀行名と支店番号が両方合うか見よう。'),
        choose('account', '種別と口座番号', number, [choice(number, `普通 ${number}`), choice('kind', `当座 ${number}`), choice('digits', `普通 ${number.slice(0, -1)}0`)],
          '普通と当座を見分けて、口座番号の最後の桁まで比べよう。'),
        choose('recipient', '受取名義', kana, [choice(wrong, wrong), choice(kana, kana)], '一文字違う名義のまま送らないように、カードの名前を見直そう。',
          { label: '振込先を確定する', effect: { destination } }),
      ], ['別の口座に届かないよう、送り先を確かめよう。', '銀行と支店、口座の種類と番号、名前の最後を見よう。', '受取カードと同じ銀行・支店から順に選び、最後に名義を直そう。'],
      `受取口座は ${destination}。振込先を指定したところだよ。まだお金は動いていないよ。`),
    exercise('transfer', [2, 3, 4], `${kana} さんの振込`, '手数料も含めて残高を確かめ、1回だけ振り込んで入金の記録を開こう。',
      [`振込前 ${yen(opening)} ／ 振込 ${yen(amount)} ／ 送り手の手数料 ${yen(fee)}`, `指定先　${destination}`], [
        enter('source', '振込後に送り手に残る額（円）', left, '振込前の残高から振込額と手数料を別々に引こう。',
          { mistakes: [[opening - amount, '送り手が払う手数料が残っているよ。']] }),
        choose('authorize', '練習認証で承認する振込', number, [choice(number, `${kana}　${yen(amount)}`), choice('other', `${wrong}　${yen(amount)}`), choice('fee', `${kana}　${yen(debit)}`)],
          '認証するのは正しい受取人へ送る金額だよ。手数料は別に払うよ。', { label: 'この振込を認証', effect: { authorized: number } }),
        press('execute', '練習の振込を1回実行', [`認証済み　${kana} ／ ${yen(amount)} ／ 手数料 ${yen(fee)}`],
          { effect: { executed: number, balance: left, credited: amount, fee } }),
        choose('receipt', '今回の受取記録', number, [choice('sent', `送金元　出金 ${yen(debit)}`), choice(number, `${bank}　入金 ${yen(amount)}`), choice('fee', `${bank}　入金 ${yen(amount - fee)}`)],
          '出金と入金は別だよ。受け取る側ではどの額が増えたかな？', { label: '受取明細を開く', details: ['振込の実行済み。受取側の履歴を照合しよう。'], effect: { viewedTransfer: number } }),
      ], ['送り手に残るお金と、相手に届くお金を分けよう。', '手数料を払う側と、認証する相手の名義を確かめよう。', '残高から振込額と手数料を引こう。振込額を認証して一度だけ実行し、同額の入金を開こう。'],
      `送り手は ${opening} − ${amount} − ${fee} ＝ ${yen(left)}。${kana} さんに届くのは${yen(amount)}だよ。`),
  ];
}

function foreignExchange(i, sellPractice = false) {
  const eur = sellPractice || i % 2 === 1;
  const pair = eur ? 'EUR/JPY' : 'USD/JPY', other = eur ? 'USD/JPY' : 'EUR/JPY';
  const unit = eur ? 'ユーロ' : '米ドル', buy = !sellPractice && [0, 2, 4].includes(i);
  const bid = (eur ? 160 : 150) + i;
  const entry = buy ? '買い' : '売り', close = buy ? '売り' : '買い';
  const quantity = [700, 1400, 600, 1200, 900, 1800][i], lots = quantity / 1000;
  const held = [800, 1100, 400, 1300, 1500, 600][i], heldLots = held / 1000;
  const position = `${sellPractice ? 'S' : 'F'}-${61 + i}`;
  const first = [300, 500, 1100, 900, 600, 400][i], second = [600, 1300, 200, 700, 500, 1700][i];
  const total = first + second;
  const histories = [
    `${pair}　新規${first}と${second}が成立。${total}を決済。`,
    `${other}　新規${total}が成立。${total}を決済。`,
    `${pair}　新規${total}を注文。まだ成立していない。`,
  ];
  const ledger = 'ABC'[i % 3];
  return [
    exercise('fx', [0], `${unit}の値段を探す`, '指定された通貨の組み合わせに切り替え、数量の単位を確かめよう。',
      [`案件　${unit}を日本円でやり取りする。取引量は${quantity}通貨。`, '左側が取引する通貨、右側が値段を表す通貨だよ。'], [
        choose('pair', '注文画面の通貨ペア', pair, ['EUR/JPY', 'USD/JPY', 'EUR/USD'].map(p => choice(p, p)),
          '左に取引する通貨、右に日本円の記号がある組み合わせかな？', { label: '通貨ペアを切り替える', effect: { pair } }),
        choose('base', '数量の読み方', `${quantity}${unit}`, ['日本円', '米ドル', 'ユーロ'].map(u => choice(`${quantity}${u}`, `${quantity}${u}`)),
          '右側は値段を表すよ。何を何通貨やり取りするのかな？', { details: [`選んだペア　${pair}`] }),
      ], ['何を、どの通貨でやり取りするか区別しよう。', '通貨ペアの斜め線の両側を見よう。', 'USDは米ドル、EURはユーロ、JPYは日本円。取引する通貨を左、日本円を右にしよう。'],
      `${pair}は${unit}を日本円で取引する組み合わせ。数量の単位は${unit}だよ。`),
    exercise('fx', [1], `${pair}の二つの値段`, `この練習では${entry}から始めるよ。始めるときの値段と、閉じる注文を確かめよう。`,
      [`注文前　Bid ${bid}.00円 ／ Ask ${bid}.04円`], [
        choose('open', '新規注文', buy ? `${bid}.04` : `${bid}.00`, [choice(`${bid}.00`, `新規売り　Bid ${bid}.00円`), choice(`${bid}.04`, `新規買い　Ask ${bid}.04円`)],
          'この練習の指定は買いと売りのどちらかな？ 買う値段と売る値段は違うよ。', { effect: { side: entry } }),
        choose('close', 'この建玉を閉じる注文', close, [choice('new', `新規${close}`), choice(close, `決済${close}`), choice(entry, `決済${entry}`)],
          '反対向きでも新規の注文だと別の取引が始まるよ。今の建玉を終える注文にしよう。', { details: [`取引中　${pair}の${entry}建玉`] }),
      ], ['取引の始まりと終わりで、向きがどう変わるか考えよう。', 'BidとAskの横の向き、それから新規か決済かを見よう。', '売りはBid、買いはAskだよ。終わるときは建玉から反対向きの決済を選ぼう。'],
      `新規${entry}は${buy ? 'Ask' : 'Bid'}。その建玉を閉じるのは決済${close}だよ。`),
    exercise('fx', [2], `${quantity}通貨の注文票`, '指定の数量を、この練習のlot（ロット）に直そう。',
      [`${pair} ／ 1lotは1,000通貨 ／ 指定は${quantity}通貨`], [
        enter('lots', '注文の数量（lot）', lots, '1lotより多いかな、少ないかな。小数点の位置を見直そう。',
          { mistakes: [[quantity, 'それは通貨数だよ。ここでは何lotになるかな？']] }),
      ], ['単位を取り違えると、取引する量も変わるよ。', '指定の通貨数と1lotあたりの通貨数を見よう。', '指定された通貨数を1,000で割って、小数点の位置を確かめよう。'],
      `${quantity} ÷ 1,000 ＝ ${lots}lot。1,000をかけて${quantity}通貨に戻れば合っているね。`),
    exercise('fx', [3], `建玉 ${position} を閉じる`, '取引中の画面から、指定された建玉だけを全決済しよう。',
      [`取引中　${position} ／ ${pair} ／ ${entry}建玉 ${held}通貨`, 'この練習では1lotが1,000通貨だよ。'], [
        choose('position', '操作する取引', position, [choice('new', `新規${close}の注文票`), choice(position, `建玉 ${position}　${pair}`), choice('closed', '決済済みの履歴')],
          '今ある建玉から操作しよう。新規の注文や、終わった取引の履歴は使えないよ。', { label: '取引を開く', effect: { openPosition: position } }),
        enter('closeLots', '全決済する数量（lot）', heldLots, '取引中の通貨数を1lotの単位に直そう。', { effect: { closeLots: heldLots } }),
        press('closePosition', `決済${close}を実行`, [`対象　${position} ／ 数量 ${heldLots}lot`], { effect: { openPosition: null, closedPosition: position, remaining: 0 } }),
        enter('remaining', 'この建玉の残量（通貨）', 0, '取引中の数量から、決済した数量を引いてみよう。', { details: [`決済済み　${position} ／ ${held}通貨`] }),
      ], ['新しい注文を増やさず、今ある取引を終えよう。', '取引中の番号、通貨数、決済後の履歴を見よう。', '番号が合う建玉を開き、数量を1,000で割ったlot数で決済しよう。決済した分を引いて残量を入れよう。'],
      `${position}の${heldLots}lotを全決済したよ。${held} − ${held} ＝ 残り0通貨だね。`),
    exercise('fx', [4], `${pair}の取引履歴`, '対象の新規注文のうち実際に成立した分を数え、条件に合う履歴を提出しよう。',
      [`条件　${pair}の新規が${total - 100}通貨以上で、全決済済み。`,
        ...['A', 'B', 'C'].map((key, j) => `帳面${key}　${histories[(j + 6 - i) % 3]}`)], [
        enter('newQuantity', '対象の新規成立量（通貨）', total, '対象ペアの「新規」で成立した分だけ数えよう。', { mistakes: [[2 * total, '決済量や未成立の注文は新規の成立量に足さないよ。']] }),
        choose('evidence', '提出する帳面', ledger, ['A', 'B', 'C'].map(key => choice(key, '帳面' + key)),
          'ペア、成立した量、全決済の三つがそろっているかな？', { label: '履歴を提出', effect: { submittedPair: pair } }),
      ], ['案件が指定した取引だけを数えよう。', '履歴の通貨ペアと「新規」「決済」「まだ成立していない」を見比べよう。', '対象ペアで成立した新規の2件を足し、同じ数量を決済した帳面を選ぼう。'],
      `${first} ＋ ${second} ＝ 新規${total}通貨。帳面${ledger}は同じ数量の決済も済んでいるね。`),
  ];
}

// First three rows are the worked cases from the playthrough mock-up.
// Last three form a separate boss set. All costs are whole practice yen.
const settlements = [
  { sale: 3600, fee: 360, ship: 240, buy: 2400, post: 200, pack: 100 },
  { sale: 4200, fee: 420, ship: 280, buy: 3100, post: 200, pack: 90 },
  { sale: 2500, fee: 250, ship: 300, buy: 1800, post: 150, pack: 80 },
  { sale: 4600, fee: 460, ship: 260, buy: 3400, post: 250, pack: 140 },
  { sale: 3900, fee: 390, ship: 210, buy: 2850, post: 230, pack: 80 },
  { sale: 2700, fee: 270, ship: 230, buy: 2000, post: 200, pack: 110 },
];

function settlement(i) {
  const { sale, fee, ship, buy, post, pack } = settlements[i];
  const payout = sale - fee - ship, profit = payout - buy - post - pack;
  return exercise('cards', [4, 2], 'シノの精算帳', '市場が預かっている売上、口座への入金、最後の利益を分けよう。',
    [`売れた額 ${yen(sale)} ／ 買い手が「受け取った」と知らせるまで、市場がお金を預かるよ。`,
      `売上から引く分　手数料 ${yen(fee)} ／ 買い手への送料 ${yen(ship)}`,
      `先に払った分　仕入れ ${yen(buy)} ／ 仕入れの送料 ${yen(post)} ／ 梱包代 ${yen(pack)}`], [
      choose('unpaid', '売れた直後の代金の状態', 'held', [choice('paid', '口座に入金済み'), choice('held', '売上はあるが未入金'), choice('listed', 'まだ出品中')],
        '買い手から「届いたよ」と連絡が来る前だよ。売れた代金は今どこにあるかな？', { effect: { unpaid: sale } }),
      enter('payout', '口座への入金額（円）', payout, '手数料と買い手への送料を、売れた額から一度ずつ引こう。', {
        details: ['買い手が受取を承認したよ。口座にいくら入るかな？'], effect: { unpaid: 0, payout },
        mistakes: [[sale, 'それは売れた額だね。市場が引く2つの金額を見よう。'], [profit, '先に払った分まで引いたみたい。まず市場から振り込まれる額を考えよう。'],
          [sale - fee, '買い手への送料も市場が引くよ。'], [sale - ship, '市場の手数料をまだ引いていないね。'], [payout - pack, '梱包代はもう払ったよ。入金のときには引かれないよ。']],
      }),
      enter('profit', '最後の利益（円）', profit, '入金額は合っているよ。仕入れ、仕入れの送料、梱包代を1回ずつ引いたかな？', {
        signed: true, details: [`入金額 ${yen(payout)} を確認できた！　払ったほうが多いと赤字だよ。利益に「−」を付けよう。`], effect: { profit },
        mistakes: [[payout, '入金額は合っているよ。そこから、先に払ったお金も引こう。'], [profit + pack, '先に払った梱包代が残っているよ。'],
          [profit + post, '仕入れのときも送料を払っているよ。'], [profit - fee, '手数料は入金額からもう引かれているよ。'], [profit - ship, '買い手への送料を2回引いていないかな？'],
          [-profit, '金額の大きさは合っているよ。黒字か赤字か、符号（＋か−）を確かめよう。']],
      }),
    ], ['口座に届いた額と、全部の費用を払った後に残る額を分けよう。', '買い手が「受け取った」と知らせたときと、「売上から引く分」「先に払った分」を見よう。',
      '買い手の連絡前は未入金。入金額は売上から手数料と買い手への送料を引こう。利益は入金額から先に払った3つを引こう。'],
    `入金額は ${sale} − ${fee} − ${ship} ＝ ${yen(payout)}。利益は ${payout} − ${buy} − ${post} − ${pack} ＝ ${yen(profit)}。${yen(Math.abs(profit))}の${profit < 0 ? '赤字' : '黒字'}だね。`);
}

function market(i) {
  const edition = ['月', '空', '花', '海', '森', '虹'][i] + '版';
  const amount = [2800, 3400, 3200, 4400, 3500, 4900][i];
  const spread = [200, 150, 250, 100, 180, 230][i];
  const side = ['裏面', '表面', '裏面', '表面', '裏面', '表面'][i];
  const corner = ['左上', '右下', '右上', '左下', '左下', '右上'][i];
  const description = `${side}の${corner}に小さな傷があります。`;
  const sale = amount + 500, buy = amount - 450, shipping = [220, 250, 180, 270, 240, 330][i];
  const post = 150, pack = 90, fee = sale / 10, profit = sale - fee - buy - shipping - post - pack;
  const board = ['厚い台紙', '硬いケース', '厚紙2枚', '段ボール板', '厚い保護板', '固い台紙'][i];
  const bag = ['防水袋', '口を閉じられるビニール袋', '防水カバー', '密閉できる袋', '防水フィルム', 'チャック付きの防水袋'][i];
  return [
    exercise('cards', [0], `${edition}の相場を探す`, '同じ条件で実際に売れた履歴を選び、値段の幅を調べよう。',
      [`出品する品　${edition}2枚 ／ 小さな傷あり`,
        `成約　${edition}2枚・小さな傷あり　${yen(amount)}と${yen(amount + spread)}`,
        `成約　星版2枚・小さな傷あり　${yen(amount + 300)} ／ ${edition}2枚・傷なし　${yen(amount + 500)}`,
        `出品中　${edition}2枚・小さな傷あり　${yen(amount + 600)}`], [
        choose('filter', '比べる履歴', edition, [choice(edition, `成約・${edition}2枚・小さな傷あり`), choice('listing', `出品中・${edition}2枚・小さな傷あり`),
          choice('mint', `成約・${edition}2枚・傷なし`), choice('star', '成約・星版2枚・小さな傷あり')],
          '希望価格と、すでに売れた価格を分けよう。版と状態も同じかな？'),
        enter('range', '高い方と安い方の差（円）', spread, '同じ条件で売れた二つの価格を見つけ、大きい方から小さい方を引こう。'),
      ], ['同じカードが実際にいくらで売れたかを比べよう。', '成約の行で、版と枚数、傷の有無を見よう。', '出品中の品を外し、条件が同じ2件を選んで値段を引き算しよう。'],
      `${edition}2枚で小さな傷がある品は${yen(amount)}と${yen(amount + spread)}で売れたね。差は${yen(spread)}だよ。`),
    exercise('cards', [1], `${edition}の検品メモ`, '買う人が傷を見つけられるよう、面・位置・傷の大きさを伝えよう。',
      [`${edition}の写真　${side} ／ ${corner}の角 ／ 小さな傷が1つ`], [
        choose('condition', '出品する状態', 'minor', [choice('mint', '傷なし'), choice('major', '大きな傷あり'), choice('minor', '小さな傷あり')],
          '傷を隠したり大きく言ったりせず、写真と同じ状態を選ぼう。'),
        enter('description', '傷の説明', description, '傷のある面と角、傷の大きさを確かめよう。', { effect: { description } }),
      ], ['買う前に傷の場所が分かるようにしよう。', '写真の面、角の位置、傷の大きさを順に見よう。', '状態を選び、「どの面の、どの角に、どんな傷があるか」を短い文にしよう。'],
      `説明の一例は「${description}」だよ。写真を添えるときも、傷のある面を選ぼう。`),
    exercise('cards', [2], `${edition}の仕入れ前の見積もり`, 'この値段で売れたときに、手数料と全部の費用を引いた利益を計算しよう。',
      [`売値 ${yen(sale)} ／ 市場の手数料は売値の10％`, `仕入れ ${yen(buy)} ／ 仕入れの送料 ${yen(post)}`,
        `梱包代 ${yen(pack)} ／ 買い手への送料 ${yen(shipping)}`], [
        enter('sellingFee', '販売手数料（円）', fee, '売値の10％は、売値を10で割った金額だよ。'),
        enter('profit', '想定利益（円）', profit, '送料は仕入れと発送の2回。販売手数料と梱包代も1回ずつ引こう。', { signed: true, details: [`販売手数料は${yen(fee)}。赤字なら「−」を付けよう。`] }),
      ], ['売れた額が全部残るかを見積もろう。', '販売手数料の割合、2種類の送料、梱包代を見よう。', '売値を10で割って手数料を出そう。売値から手数料、仕入れ代、両方の送料、梱包代を引こう。'],
      `販売手数料は${yen(fee)}。利益は ${sale} − ${fee} − ${buy} − ${post} − ${pack} − ${shipping} ＝ ${yen(profit)}だよ。`),
    exercise('cards', [3], `${edition}の発送準備`, '雨の中で届いても、折れずにぬれない包みにしよう。',
      [`使える物　${board}、${bag}、薄い紙、紙袋`], [
        choose('bend', '折れを防ぐ物', board, [choice(board, board), choice('paper', '薄い紙'), choice(bag, bag)],
          '押されても曲がりにくいのはどれかな？', { label: 'カードを保護する', effect: { board } }),
        choose('water', '雨を防ぐ物', bag, [choice('paper', '紙袋'), choice(bag, bag), choice('none', 'そのまま送る')],
          '水がしみ込まず、全体を覆える物を選ぼう。', { label: 'カードを包む', effect: { bag } }),
        press('ship', 'この包みで発送する', [`折れ対策　${board} ／ 雨対策　${bag}`], { effect: { shipped: edition } }),
      ], ['カードを折れと水ぬれの両方から守ろう。', '材料の硬さと、水を通すかどうかを考えよう。', '硬い物で曲がらないように支え、水を通さない物で包んでから送ろう。'],
      `${board}で折れを防ぎ、${bag}で雨から守って発送できたね。`),
    settlement(i),
  ];
}
