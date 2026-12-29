import {comparisonPanels} from './content-points.js';
// No wallet changes here. The regular STEP still owns all effects and rewards.
const number=n=>Number(n).toLocaleString('ja-JP');
const yen=n=>number(n)+'円';
const offers=comparisonPanels.shoppingOffers;
const destinations=comparisonPanels.exchangeTargets;
export function quoteGift(id,points,balance=300){
 const d=destinations.find(o=>o.id===id);
 if(!d||!Number.isInteger(points)||points<0||points>balance)return {error:'持っているポイントより多いよ。残高を見直そう。'};
 if(points<d.minimum)return {error:`${d.name}は${d.minimum}Pから。あと${d.minimum-points}P足りないよ。`};
 if(points%d.unit)return {error:`${d.unit}Pずつ交換できるよ。端数を確かめよう。`};
 return {amount:Math.round((points-d.fee)*d.factor),remaining:balance-points,days:d.expiresDays,planned:d.plannedUse};
}
export function orderTotals(coupon,goods=2000,shipping=0){
 const eligible=goods-coupon;
 return {eligible,payment:eligible+shipping,short:Math.max(0,2000-eligible)};
}
const row=(value,name,note)=>({value,name,note});
const giftChoices=['B','C','A'].map(id=>{
 const d=destinations.find(item=>item.id===id);
 const quote=quoteGift(id,300);
 return row(id,`${id}　${d.name.replace('のギフト','')}`,quote.error?'最低 '+d.minimum+'P から':`${quote.amount}円分 ／ ${quote.days}日間有効`);
});
const cards={
 P021:{
  title:'日用品を買う案件',goal:'まず、追加のお金がかからない案件を開こう。',source:'同じ品でも、入口ごとに特典と費用が違うよ。ハルと2つの候補を集めよう。',
  choices:[row('B','案件B　500P','別に送料が600円'),row('A','案件A　300P','追加の出費なし'),row('C','案件C　600P','別に1,000円分の品が必要')],
  correct:'A',submit:'案件の詳細を開く',hint:'送料も支払いの一部になるよ。',error:'商品代のほかに払うお金を探してね。'
 },
 P024:{
  title:'比較用にもう1件',goal:'次は、送料がかかる案件を開こう。',source:'いまの候補は案件A。ハルは、送料を払ってもお得なのか知りたいんだ。',
  choices:[row('A','案件A　300P','比較に追加済み'),row('C','案件C　600P','別に1,000円分の品が必要'),row('B','案件B　500P','別に送料が600円')],
  correct:'B',submit:'案件の詳細を開く',hint:'送料は、お店から家まで届けてもらうお金だよ。',error:'余分な品を買うお金と、商品を届けてもらうお金を区別しよう。'
 },
 P045:{
  title:'まいにちストア・注文の確認',goal:'支払う合計を入れて、注文を確定しよう。',source:'洗剤 900円、ティッシュ 600円、石けん 500円。値引きと送料は0円。練習用のカードで払うよ。',
  field:'支払う合計（円）',correct:2000,submit:'練習の注文を確定',hint:'まず900円と600円で1,500円。石けんも忘れずにね。ポイントはあとで付くよ。',
  error:'券は外したよ。まだもらっていないポイントは引かず、3つの品の合計を入れよう。',success:'注文できた！　ハルの買い物の控えがメールに届くよ。'
 },
 P013:{
  title:'受信箱',goal:'今の会員登録に使うメールを開こう。',source:'登録したのはコツコツモール。今届いた手紙はどれ？',
  choices:[row('ad','コツコツモール　新商品','今届いたお知らせ'),row('registration-mail','コツコツモールの会員登録','今届いたお知らせ'),row('old','会員登録のお知らせ','昨日・まいにちストア')],
  correct:'registration-mail',submit:'選んだメールを開く',error:'送り主と件名を両方見てね。商品のお知らせや昨日の手紙には、今回のコードはないよ。',
  hint:'今日届いたメールのうち、会員登録のためのものを探そう。',success:'登録の手紙を見つけた！　次は本文のコードだよ。'
 },
 P027:{
  title:'案件の比較',goal:'同じ品を買うよ。一番お得な案件を選ぼう。',source:'1Pは1円分。ポイントから、余分に払うお金を引いて比べよう。',
  choices:[1,0,2].map(i=>{const o=offers[i];return row(o.id,`${o.name}　${o.points}P`,o.additionalCost?`${i===1?'送料':'余分な買い物'} ＋${yen(o.additionalCost)}`:'追加の出費なし');}),
  submit:'この案件で進む',hint:'ポイントより出費が多いと、もらった分より払う分が多くなるよ。',
  error:v=>{
   const o=offers.find(item=>item.id===v);
   return o?`${o.points}Pでも${yen(o.additionalCost)}余分に払うと、${yen(-o.netValue)}の持ち出しだよ。別の札も見よう。`:'案件の札を押そう。';
  },success:'キツネの見せかけを見破った！　追加の出費がないから、300円分がそのまま残るよ。'
 },
 P032:{
  title:'参加した案件A',goal:'参加の記録が残る入口からお店へ行こう。',source:'ハルの条件　参加した案件の中のリンクから店に入ること。これを「経由」と呼ぶよ。',
  choices:[row('direct','お気に入りから開く','まいにちストアに直接入る'),row('offer','ショップへ進む','案件Aのページの中にあるリンク')],
  correct:'offer',submit:'この入口から店へ',hint:'同じお店でも、どこから入ったかが大切だよ。',
  error:'お気に入りから直接入ると、案件Aを通った記録が残らないよ。',success:'商店に足あとがついた！　参加した案件の入口から来た記録だよ。'
 },
 P037:{
  title:'値引きのお試し',goal:'注文する前に、値引き券を試してみよう。',source:'商品は2,000円。ポイントが付くのは、値引き後の商品代が2,000円以上のときだよ。',
  choices:[row(0,'今のまま','値引きなし'),row(100,'クーポンを試す','100円引き')],
  submit:'金額を試算する',hint:'試算はお試しの計算。まだ注文しないよ。',error:'今は値引きしたときの金額を調べる番だよ。クーポンを試してみよう。'
 },
 P038:{
  title:'カートを調整',goal:'ポイントが付くようにカートを直そう。',source:'条件は、値引き後の商品代が2,000円以上。送料は数えないよ。',
  choices:[row(100,'値引き券を残す','100円引き'),row(0,'値引き券を外す','値引きなし')],submit:'この内容に決める',
  hint:'いまの商品代と条件の差を見て、券を残すか外すか決めよう。',
  error:'100円安くなるけれど、1,900円では300Pの条件に100円足りないよ。',success:'値引きのまぼろしを破った！　商品代が2,000円に戻ったよ。'
 },
 P043:{
  title:'支払い方法',goal:'ゲーム内だけで支払える方法を選ぼう。',source:'ハルは練習用のカードを登録したよ。本物のカードは使わないよ。',
  choices:[row('DEMO','登録済みのDEMOカード','教材専用'),row('none','選択を取り消す','支払い方法なし')],submit:'支払い方法を決める',
  hint:'DEMOは練習用という意味だよ。',error:'何も選んでいないと、注文の確認へ進めないよ。'
 },
 P052:{
  title:'ブラウザーのタブ',goal:'ポイントの通帳があるタブに戻ろう。',source:'タブは、開いたままのページのこと。買った品は店で、ポイントの記録は参加したサイトで見られるよ。',
  choices:[row('mall','コツコツモール','参加中の案件とポイントの記録'),row('store','まいにちストア','日用品の注文とお届け先')],
  correct:'mall',submit:'このタブに戻る',hint:'注文ができたのはお店。ポイントをもらうために参加したのは、どこだったかな？',error:'そこは注文をしたお店だよ。ポイントの記録は、案件に参加したサイトで探そう。'
 },
 P064:{
  title:'問い合わせの送信先',goal:'相談する窓口を選んで、問い合わせを送ろう。',source:'注文 PQ-001 ／ 承認の予定を過ぎても判定待ち ／ 案件Aの条件を添付。商品の配達に問題はないよ。',
  choices:[row('delivery','まいにちストア','商品のお届け・返品の相談'),row('points','コツコツモール','ポイントの相談')],
  correct:'points',submit:'問い合わせを送る',hint:'調べてほしいのは、買った品とポイントのどちらかな？',error:'商品は届いているよ。判定待ちが続いているポイントを調べられる窓口を探そう。',success:'ミナの問い合わせが届いたよ。返事を待とう！'
 },
 P054:{
  title:'ポイント通帳',goal:'保存した控えと同じ注文を開こう。',source:'注文番号を見比べよう。似た番号の記録もあるよ。',
  choices:[row('PQ-010','PQ-010　日用品','以前の注文・承認済み'),row('PQ-001','PQ-001　日用品','0日目・判定待ち 300P')],
  correct:'PQ-001',submit:'取引の明細を開く',hint:'番号の最後の3文字を、控えと同じ順番で読もう。',error:'前の注文だよ。今回の注文は、どの数字で終わるかな？'
 },
 P055:{
  title:'通帳のカレンダー',goal:'最初に問い合わせできる日まで進めよう。',source:'承認の予定は14日目まで。まだ「判定待ち」なら、その次の日から問い合わせできるよ。',
  field:'進める先（何日目？）',correct:15,submit:'ゲーム内の日付を進める',hint:'「14日目まで」は、14日目もまだ待つということ。次の日は何日目かな？',
  error:v=>Number(v)<=14?'その日はまだ確認を待つ期間だよ。予定の翌日を探してね。':'最初に連絡できる日を過ぎているよ。予定の最終日に1を足してみよう。',success:'ミナがカレンダーに印を付けた！　15日目。判定待ちの300Pは、まだ使えないよ。'
 },
 P058:{
  title:'問い合わせ',goal:'調べてほしい注文の番号を入れよう。',source:'控えを見て入力しよう。英字と数字をつなぐ「-」も番号の一部だよ。',field:'注文番号',text:true,submit:'この注文番号で進む',
  hint:'控えの「PQ」で始まる番号だよ。下のボタンで控えを写せるよ。',error:'注文番号の英字、横線、数字の順番を、控えと見比べよう。'
 },
 P060:{
  title:'連絡する理由',goal:'通帳を見て、いま困っていることを選ぼう。',source:'今日は15日目。注文は取り消していないよ。14日目までに付く予定の300Pは、まだ判定待ち。',
  choices:[row('cancel','注文を取り消したい'),row('before-due','まだ承認予定日前'),row('overdue','承認予定を過ぎている')],
  submit:'この理由で進む',hint:'今日の日付は、承認する予定の日より前かな、後かな？',
  error:v=>v==='cancel'?'注文は残したまま、ポイントが付かない理由を調べたいんだ。':'予定の14日目と、今日の15日目を見比べよう。'
 },
 P062:{
  title:'画面メモの一覧',goal:'ポイントの条件を証明できるメモを添えよう。',source:'注文控えはもうあるよ。いくら買うと何ポイント付くのか、調べられる資料を探そう。',
  choices:[row('offer-conditions','案件Aの条件　0日目','対象金額と特典の記録'),row('product-page','日用品の紹介','商品の写真と使い方')],
  submit:'選んだ資料を添付',hint:'添付は、一緒に送ること。注文した日の条件が分かる資料を使おう。',error:'商品の紹介には、ポイントが付く条件は書かれていないよ。',success:'ミナの手紙に、注文と条件の控えがそろった！'
 },
 P069:{
  title:'交換先の比較',goal:'ハルが買い物に使える交換先を選ぼう。',source:'今は300P。10日後にまいにちストアで使うよ。ほかの店には行かないよ。手数料はどれも0円。',
  choices:giftChoices,submit:'この交換先で進む',hint:'金額が多くても、行く店や使う日に合うかな？　最低は、交換に必要な一番少ないポイント数だよ。',
  error:v=>v==='B'?'330円分でも別のお店用だね。7日で切れるから、10日後には使えないよ。':'現金にするには500P必要。300Pでは200P足りないよ。'
 },
 P071:{
  title:'ポイント交換',goal:'交換できるポイントを全部使おう。',source:'承認済み 300P ／ 100Pずつ交換できるよ。交換後の残りが0Pになるようにしよう。',
  field:'交換するポイント数（P）',submit:'このポイント数で進む',hint:'100Pと入力して残りを見てみよう。数字を直せば、別の額も試せるよ。',
  error:v=>quoteGift('A',v).error??`まだ${300-v}P残るよ。今回は全部をギフトにするよ。`
 },
 P077:{
  title:'ギフトの履歴',goal:'ハルがもう使えるギフトの明細を開こう。',source:'申請しただけでは使えないよ。受け取りまで済んだ記録を見つけよう。',
  choices:[row('request','交換を申請　300P','交換の申し込みを受け付けました'),row('received','受取済み　300円分','まいにちストアの練習ギフト')],
  correct:'received',submit:'受取履歴を開く',hint:'申し込みと、受け取った記録を見分けよう。',error:'申請は「交換をお願いします」と頼んだ記録だよ。受け取った後の明細を開こう。',success:'受取済みの印を発見！　ハルの店で300円分を使えるよ。'
 }
};
export function shoppingCard(step){
 const card=cards[step?.id];
 if(!card)return null;
 return {...card,correct:card.correct??step.value};
}
export function checkShopping(step,raw){
 const card=shoppingCard(step);
 if(!card)throw Error('いまの画面を開き直そう。');
 let value=String(raw??'').normalize('NFKC').trim();
 if(!value)throw Error(card.choices?'先に、使う項目を選んでね。':'入力欄を押してから書こう。');
 if(typeof card.correct==='number'){
  if(!/^[0-9]{1,6}$/.test(value))throw Error('単位を付けずに数字だけで入力しよう。');
  value=Number(value);
 }else if(card.text)value=value.toUpperCase().replace(/[－ー−]/g,'-');
 if(value!==card.correct)throw Error(typeof card.error==='function'?card.error(value):card.error);
 return value;
}
const notes={
 P020:'ハルの依頼　必要な日用品だけを買いたい。案件は、条件を守るとポイントがもらえるお店の案内だよ。',
 P022:'案件A　300P ／ 追加の出費なし。比較に入れると、あとで別の案件と並べられるよ。',
 P023:'候補 1件　案件Aを保存したよ。次は別の入口を探そう。',
 P025:'案件B　500P ／ 送料600円。送料は商品代のほかにかかるよ。',
 P026:'候補に入れたA・Bに、おすすめのCも加えて見比べよう。ポイントと追加で払うお金に注目！',
 P028:'案件A　日用品セットで300P。条件を調べて、ポイントが付かない買い方を避けよう。',
 P029:'値引き後の商品代が2,000円以上。送料は含めないよ。参加登録をして、案件のリンクからお店へ行こう。',
 P030:'案件Aの条件 ／ 0日目　値引き後の商品代が2,000円以上。送料は数えないよ。注文を取り消すとポイントは付かないよ。参加登録と案件からの入店が必要。',
 P031:'案件Aの条件を保存したよ。お店へ行く前に、この案件を使うことをモールに知らせよう。',
 P033:'ハルの買い物メモ　洗剤、ティッシュ、石けん。3つそろうセットを見よう。',
 P034:'日用品セット　洗剤900円 ＋ ティッシュ600円 ＋ 石けん500円。送料0円。',
 P035:'カート 1点　日用品セットが入ったよ。まだ注文していないよ。',
 P036:'日用品セット 2,000円 ／ 送料0円。100円引きの券が届いたよ。使ってもポイントは付くかな？',
 P039:'商品代 2,000円 ／ 送料0円。条件どおりだね。次は届け先を決めよう。',
 P040:'練習カードの宛先を使おう。自分の住所は入れないでね。',
 P041:'このゲームの中だけで使う、練習用のお届け先だよ。',
 P042:'届け先を登録したよ。次は支払いに使うカードを決めよう。',
 P044:'日用品セット 1点 ／ クーポンなし ／ 送料0円 ／ 練習用のDEMOカード。',
 P053:'通帳には、まだ使えない「判定待ち」と、もう使える「承認済み」があるよ。',
 P056:'15日目。承認の予定を過ぎたけれど、まだ判定待ちだ。注文の記録を調べてもらおう。',
 P057:'問い合わせには、どの買い物か分かる注文番号が必要だよ。',
 P059:'注文の控え　PQ-001 ／ 日用品2,000円。今日は15日目だよ。',
 P061:'注文の控えはそろったよ。ハルが保存した画面メモも一緒に送ろう。',
 P063:'入力できたよ。注文番号・理由・付けた資料の3つを見直そう。',
 P065:'問い合わせを送ったよ。返事が来る日まで、ゲーム内の時間を進めよう。',
 P067:'お店から回答が届いたよ。通帳で、使えるポイントが増えたか確かめよう。',
 P068:'承認済み 300P。どこで、いつ使うかによって交換先を決めよう。',
 P070:'まいにちストア ／ 100Pから100Pずつ交換できるよ。受け取ってから30日間使えるよ。',
 P072:'まいにちストア　300Pで300円分 ／ 手数料0円。申請した後に受け取りが必要だよ。',
 P073:'交換内容　300P → 300円分のギフト。申請後の残りは0P。有効期限は受け取ってから30日間だよ。',
 P076:'受け取りのページが開いたよ。ギフトを追加して、お店で使えるようにしよう。'
};
export function shopStep(step){
 const card=shoppingCard(step);
 if(card)return {...step,instruction:card.goal,screenTitle:card.title,details:[card.source],hints:[card.source,card.hint,card.goal]};
 if(notes[step?.id])return {...step,details:[notes[step.id]]};
 if(/^PO-0[2-6]$/.test(step?.questId))return {...step,details:[]};
 return step;
}
