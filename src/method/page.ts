/** 推薦方法。靜態頁，沒有程式。對照表的數字由 lib/arrivals.ts 產生。 */
import info from '../../public/data/station-info.json';
import { DAYS_NOTE, SPAN, footer, head, header } from '../home/page';
import { words, type Lang } from '../home/words';
import { arrivalsSection } from '../lib/arrivals';

const names = info.stations as unknown as Record<string, { en: string }>;
const text = {
  zh: { title: '推薦方法', description: '順路怎麼用台北捷運人流的 PageRank、偏好和旅行成本算出推薦。', foot: `依 ${SPAN}的歷史旅運紀錄計算，不是即時人潮。` },
  en: { title: 'How it works', description: 'How Shunlu turns the PageRank of Taipei Metro trips, your preference and the travel cost into suggestions.', foot: `Based on past trips from ${words.en.span}. This is not live crowding.` },
};

/** 整頁都是文章，所以兩種語言各寫一份。段落、公式和數字要相同，test_pages.mjs 會比對。 */
export function renderMethod(lang: Lang = 'zh'): string {
  const x = text[lang], pair = { zh: '/method', en: '/en/method' };
  return `${head(words[lang].title(x.title), x.description, 'method', '', lang, pair)}
<body class="page method">
${header('method', lang, lang === 'zh' ? pair.en : pair.zh)}
${lang === 'en' ? english() : chinese()}
${footer(x.foot, lang)}
</body>
</html>`;
}

const chinese = () => `<main id="main" class="in">
<div class="lead"><h1>推薦方法</h1><p>這套推薦延伸自台北捷運人流的 PageRank 研究。先用人流算出每站的 PageRank，再從中取出兩個訊號，和偏好、旅行成本一起排序。</p></div>
<section class="part">
  <h2>第一步：從人流算出 PageRank</h2>
  <div>
    <p>把捷運站當成節點，站和站之間的人次當成連結，每個時段各排一張 119 × 119 的轉移矩陣。</p>
    <div class="formula" role="img" aria-label="模型轉移機率 p ij 等於 gamma 乘以 e ij 除以 s i，加上一減 gamma 乘以一除以 n">
      <span><i>p<sub>ij</sub></i> = γ × (<i>e<sub>ij</sub></i> / <i>s<sub>i</sub></i>) + (1 − γ) × (1 / <i>n</i>)</span>
    </div>
    <dl>
      <div><dt><i>e<sub>ij</sub></i></dt><dd>這個時段從站 <i>i</i> 到站 <i>j</i> 的人次。</dd></div>
      <div><dt><i>s<sub>i</sub></i></dt><dd>從站 <i>i</i> 出發的總人次。</dd></div>
      <div><dt><i>γ</i> = 0.85</dt><dd>阻尼係數。另外 0.15 平均分給所有站。</dd></div>
      <div><dt><i>n</i></dt><dd>站數，共 119 站。</dd></div>
    </dl>
    <p>反覆計算 <i>π</i> = <i>π</i> × <i>P</i> 直到不再變動（冪次法），得到的 <i>π</i> 就是每站的 PageRank，全部加起來是 1。從重要的站來的人越多，這一站的分數越高。</p>
    <p>推薦用 ${SPAN}的累積資料。先把同一種日子每天的人次加起來，再用加總後的人次算一次 PageRank，不是把每個月的 PageRank 拿來平均。平日、假日、連假分開算。${DAYS_NOTE}</p>
  </div>
</section>
<section class="part">
  <h2>第二步：從 PageRank 取出兩個訊號</h2>
  <div>
    <p>直接用 PageRank 排名，每個人都會被推薦到同樣的大站。所以推薦看的是「和平常比」和「從你這站看」。</p>
    <dl>
      <div><dt>時段熱度</dt><dd>這一站這個時段的 PageRank，除以它六個時段的平均。大於 1 表示比平常熱門，不是即時擁擠程度。</dd></div>
      <div><dt>特別常去</dt><dd>從出發站去這一站的人次占比，除以這一站這個時段的 PageRank。PageRank 是全網的基準，大於 1 表示從這裡去的比例高過基準。</dd></div>
    </dl>
  </div>
</section>
<section class="part">
  <h2>第三步：合成推薦分數</h2>
  <div>
    <p>兩個 PageRank 訊號，加上偏好和旅行成本，一共四項。選了偏好時，先排除偏好分數低於 0.6 的站。分數只用來排列本次候選，0.79 不代表 79% 適合你。</p>
    <div class="formula" role="img" aria-label="分數等於 0.45 乘以偏好，加 0.20 乘以正規化時段熱度，加 0.15 乘以正規化特別常去，減 0.20 乘以正規化旅行成本">
      <span>分數 = 0.45 × 偏好</span>
      <span>+ 0.20 × norm(min(1.8, 時段熱度))</span>
      <span>+ 0.15 × norm(ln(1 + min(6, 特別常去)))</span>
      <span>− 0.20 × norm(旅行成本)</span>
    </div>
    <dl>
      <div><dt>偏好</dt><dd>網站原有的車站特色分數，0 到 1，和 PageRank 無關。指定偏好時，只列分數達 0.6 的站。選「不限」時取五種分數的平均，不設 0.6 門檻。沒有查到代表性地點的項目給 0.2。</dd></div>
      <div><dt>旅行成本</dt><dd>每搭一站計 1 點，每次轉乘另計 3 點，採總點數最低的路徑。轉乘成本是模型假設，不代表分鐘數。</dd></div>
    </dl>
    <p>符合的站不足三個時會說明原因，不拿低分的站湊數。</p>
    <details>
      <summary>正規化與資料不足如何處理？</summary>
      <div class="formula" role="img" aria-label="正規化值等於 x 減最小值，再除以最大值減最小值"><span>norm(<i>x</i>) = (<i>x</i> − <i>x</i><sub>min</sub>) ÷ (<i>x</i><sub>max</sub> − <i>x</i><sub>min</sub>)</span></div>
      <p>範圍取自出發站以外的所有站，不只是符合偏好的站，所以換偏好不會改變尺度。若所有值相同，norm 回傳 0.5。更換出發站、日子或時段會改變範圍，因此分數不適合跨次比較。</p>
      <p>沒有抵達紀錄的站，以及資料開始之後才通車的站，時段熱度和特別常去都視為資料不足，不加分，也不用其他數字代替。晚通車的站仍然可以當出發站，用它通車後的人次計算。</p>
    </details>
    <details>
      <summary>使用展示資料時</summary>
      <p>展示用的合成資料沿用原本的公式，偏好分數取自同一份車站特色，不設 0.6 門檻。網站首頁不使用展示資料。</p>
      <div class="formula" role="img" aria-label="推薦分數等於正規化熱門度、人流連結及偏好的加權和，減去正規化旅行成本">
        <span>Score(<i>i</i> → <i>j</i>, <i>t</i>, pref) =</span>
        <span><i>w</i><sub>1</sub> × norm(PR<sub><i>j</i></sub>(<i>t</i>))</span>
        <span>+ <i>w</i><sub>2</sub> × norm(transition<sub><i>ij</i></sub>(<i>t</i>))</span>
        <span>+ <i>w</i><sub>3</sub> × PreferenceMatch(<i>j</i>, pref)</span>
        <span>− <i>w</i><sub>4</sub> × norm(TravelCost(<i>i</i>, <i>j</i>))</span>
      </div>
      <p class="note">熱門度、人流連結、偏好、旅行成本的權重依序為 0.30、0.25、0.30、0.15。</p>
    </details>
  </div>
</section>
<section class="part">
  <h2>這套公式的限制</h2>
  <div>
    <p>車站特色分數由人工設定。78 站依 2026 年 12 月的網路資料整理，其他 41 站沒有逐筆來源，還在審核。權重沒有用真實使用者驗證，只能說結果更貼近特色分數、更多元，不能說推薦更準。</p>
    <p>旅行成本會讓近的站佔優勢。特色分數高又在市中心的站，例如西門，仍然常拿第一。</p>
  </div>
</section>
<section class="part">
  <h2>PageRank 和到站人次差多少？</h2>
  <div>
    ${arrivalsSection()}
  </div>
</section>
<section class="part">
  <h2>目前推薦資料來源</h2>
  <div>
    <p>推薦、站點頁和「城市的一天」使用 ${SPAN}的台北捷運起訖站統計，在瀏覽器裡計算。新的月份發布後會加進來。單月、全年和個別連假在研究頁。真實資料有缺時不用合成資料補值。</p>
    <p>推薦只用旅運資料、固定路網和車站特色，沒有使用周邊地點資料。</p>
    <p>這是歷史資料的探索工具，不提供即時人潮、營運狀態或已核實的旅程時間。完整地圖與交通資料核對將在後續版本處理。</p>
  </div>
</section>
</main>`;

const english = () => `<main id="main" class="in">
<div class="lead"><h1>How it works</h1><p>These suggestions grew out of a study of PageRank on Taipei Metro trips. Trips give every station a PageRank. Two signals are taken from it and combined with what you want to do and the cost of getting there.</p></div>
<section class="part">
  <h2>Step 1: from trips to PageRank</h2>
  <div>
    <p>Each station is a node and the trips between stations are the links. Every time slot has its own 119 × 119 transition matrix.</p>
    <div class="formula" role="img" aria-label="The transition probability p i j equals gamma times e i j divided by s i, plus one minus gamma times one divided by n">
      <span><i>p<sub>ij</sub></i> = γ × (<i>e<sub>ij</sub></i> / <i>s<sub>i</sub></i>) + (1 − γ) × (1 / <i>n</i>)</span>
    </div>
    <dl>
      <div><dt><i>e<sub>ij</sub></i></dt><dd>Trips from station <i>i</i> to station <i>j</i> in this time slot.</dd></div>
      <div><dt><i>s<sub>i</sub></i></dt><dd>All trips that start at station <i>i</i>.</dd></div>
      <div><dt><i>γ</i> = 0.85</dt><dd>The damping factor. The other 0.15 is shared equally among all stations.</dd></div>
      <div><dt><i>n</i></dt><dd>The number of stations, 119.</dd></div>
    </dl>
    <p>Repeating <i>π</i> = <i>π</i> × <i>P</i> until it stops changing (the power method) gives <i>π</i>, the PageRank of every station. Together they add up to 1. The more trips a station receives from important stations, the higher it scores.</p>
    <p>Suggestions use all data from ${words.en.span}. Trips on the same kind of day are added up first, and PageRank is calculated once from the total. It is not an average of monthly PageRanks. Weekdays, weekends and long holidays are kept apart. ${words.en.daysNote}</p>
  </div>
</section>
<section class="part">
  <h2>Step 2: two signals from PageRank</h2>
  <div>
    <p>Ranking by PageRank alone would send everyone to the same big stations. So the suggestions ask how a station compares with its usual self, and how it looks from where you are.</p>
    <dl>
      <div><dt>Popular at this hour</dt><dd>The station's PageRank in this time slot, divided by its average over six time slots. Above 1 means more popular than usual. It is not live crowding.</dd></div>
      <div><dt>Popular from here</dt><dd>The share of trips from your station that go there, divided by its PageRank in this time slot. PageRank is the baseline for the whole network. Above 1 means people go there from your station more than the baseline.</dd></div>
    </dl>
  </div>
</section>
<section class="part">
  <h2>Step 3: the score</h2>
  <div>
    <p>The two PageRank signals, your preference and the travel cost make four parts. When you choose a preference, stations that score below 0.6 for it are left out first. The score only puts this set of stations in order. 0.79 does not mean a 79% match.</p>
    <div class="formula" role="img" aria-label="Score equals 0.45 times preference, plus 0.20 times normalised popular at this hour, plus 0.15 times normalised popular from here, minus 0.20 times normalised travel cost">
      <span>score = 0.45 × preference</span>
      <span>+ 0.20 × norm(min(1.8, popular at this hour))</span>
      <span>+ 0.15 × norm(ln(1 + min(6, popular from here)))</span>
      <span>− 0.20 × norm(travel cost)</span>
    </div>
    <dl>
      <div><dt>Preference</dt><dd>This site's own score for what a station offers, from 0 to 1. It has nothing to do with PageRank. Under a chosen preference, only stations scoring 0.6 or more are listed. "Any" uses the average of the five scores without the 0.6 limit. Where nothing notable was found, the score is 0.2.</dd></div>
      <div><dt>Travel cost</dt><dd>Each stop costs 1 point and each change another 3. The route with the fewest points is used. The cost of a change is an assumption of the model, not a travel time.</dd></div>
    </dl>
    <p>When fewer than three stations fit, the page says why. It does not fill the list with low scores.</p>
    <details>
      <summary>Normalisation and missing data</summary>
      <div class="formula" role="img" aria-label="The normalised value equals x minus the minimum, divided by the maximum minus the minimum"><span>norm(<i>x</i>) = (<i>x</i> − <i>x</i><sub>min</sub>) ÷ (<i>x</i><sub>max</sub> − <i>x</i><sub>min</sub>)</span></div>
      <p>The range covers every station except your starting point, not only those that fit your preference, so changing the preference does not change the scale. If all values are equal, norm returns 0.5. A different starting point, kind of day or time slot changes the range, so scores should not be compared between searches.</p>
      <p>For stations without recorded arrivals, and those that opened after the data began, both signals count as missing. They add nothing and are not replaced by other numbers. A station that opened later can still be a starting point, using trips since it opened.</p>
    </details>
    <details>
      <summary>With demonstration data</summary>
      <p>Made-up demonstration data keeps the original formula. Preference scores come from the same station notes, without the 0.6 limit. This site does not use demonstration data.</p>
      <div class="formula" role="img" aria-label="The score equals the weighted sum of normalised popularity, trip links and preference, minus normalised travel cost">
        <span>Score(<i>i</i> → <i>j</i>, <i>t</i>, pref) =</span>
        <span><i>w</i><sub>1</sub> × norm(PR<sub><i>j</i></sub>(<i>t</i>))</span>
        <span>+ <i>w</i><sub>2</sub> × norm(transition<sub><i>ij</i></sub>(<i>t</i>))</span>
        <span>+ <i>w</i><sub>3</sub> × PreferenceMatch(<i>j</i>, pref)</span>
        <span>− <i>w</i><sub>4</sub> × norm(TravelCost(<i>i</i>, <i>j</i>))</span>
      </div>
      <p class="note">The weights for popularity, trip links, preference and travel cost are 0.30, 0.25, 0.30 and 0.15.</p>
    </details>
  </div>
</section>
<section class="part">
  <h2>Limits of this formula</h2>
  <div>
    <p>The station scores were set by hand. 78 stations are based on web pages found in December 2026. The other 41 have no source for each score and are still under review. The weights have not been tested with real users. We can say the results follow the station scores more closely and are more varied, not that the suggestions are more accurate.</p>
    <p>Travel cost favours stations close to you. Central stations with high scores, such as Ximen, still often come first.</p>
  </div>
</section>
<section class="part">
  <h2>How far apart are PageRank and arrivals?</h2>
  <div>
    ${arrivalsSection('en', name => names[name].en)}
  </div>
</section>
<section class="part">
  <h2>Where the data comes from</h2>
  <div>
    <p>Suggestions, station pages and "A day in the city" use Taipei Metro trips between stations from ${words.en.span}, calculated in your browser. New months are added after they are published. Single months, full years and individual holidays are on the research page. Gaps in the real data are never filled with made-up data.</p>
    <p>Suggestions use only ridership data, a fixed network and the station notes. They use no data about the places around a station.</p>
    <p>This is a tool for exploring past data. It gives no live crowding, service status or verified travel times. A full map and a check of the transport data are left for a later version.</p>
  </div>
</section>
</main>`;
