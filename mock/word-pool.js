/**
 * 示例词库（真实词条，用于未导入内容时的演示）
 * 字段顺序：word, phonetic, pos, meaning, example, exampleCn, collocation, mnemonic
 * 生产环境请通过「导入」用真实词库整体替换（见 tools/import-words.js）
 */
const RAW = [
  ['abandon', '/əˈbændən/', 'v.', '放弃；抛弃', 'They had to abandon the plan.', '他们不得不放弃该计划。', 'abandon oneself to 沉溺于', 'a + band(乐队) + on：乐队散了，只好放弃演出'],
  ['absorb', '/əbˈsɔːb/', 'v.', '吸收；理解', 'Plants absorb carbon dioxide from the air.', '植物从空气中吸收二氧化碳。', 'be absorbed in 全神贯注于', 'ab(加强) + sorb(吸收) → 吸收'],
  ['abstract', '/ˈæbstrækt/', 'adj./n.', '抽象的；摘要', 'The idea is too abstract to explain.', '这个概念太抽象，难以解释。', 'in the abstract 抽象地', 'abs(离开) + tract(拉) → 从具体中抽离'],
  ['accelerate', '/əkˈseləreɪt/', 'v.', '加速；促进', 'Technology can accelerate economic growth.', '科技能加速经济增长。', 'accelerate the pace of 加快…的步伐', 'ac + celer(快) + ate → 使变快'],
  ['accessible', '/əkˈsesəbl/', 'adj.', '可到达的；易懂的', 'The museum is accessible by bus.', '这家博物馆乘公交可达。', 'be accessible to 可为…所用', 'access(进入) + ible(能…的)'],
  ['accommodate', '/əˈkɒmədeɪt/', 'v.', '容纳；适应', 'The hall can accommodate 500 people.', '大厅可容纳 500 人。', 'accommodate oneself to 使自己适应', 'ac + com + mod(方式) → 调整方式以适应'],
  ['accompany', '/əˈkʌmpəni/', 'v.', '陪伴；伴随', 'She accompanied me to the station.', '她陪我去了车站。', 'be accompanied by 伴随着', 'ac + company(同伴) → 陪伴'],
  ['accumulate', '/əˈkjuːmjəleɪt/', 'v.', '积累；积聚', 'He accumulated a lot of experience.', '他积累了丰富的经验。', 'accumulate wealth 积累财富', 'ac + cumul(堆积) + ate'],
  ['adequate', '/ˈædɪkwət/', 'adj.', '足够的；胜任的', 'The salary is adequate for daily needs.', '这份工资足以应付日常开销。', 'be adequate for 对…足够', 'ad + equ(相等) + ate → 与需求相等'],
  ['adjust', '/əˈdʒʌst/', 'v.', '调整；适应', 'You can adjust the seat height.', '你可以调节座椅高度。', 'adjust to 适应', 'ad + just(正确) → 调正'],
  ['advocate', '/ˈædvəkeɪt/', 'v./n.', '提倡；拥护者', 'Many experts advocate a balanced diet.', '许多专家提倡均衡饮食。', 'advocate for 为…倡导', 'ad + voc(喊) + ate → 为…呼喊'],
  ['aggressive', '/əˈɡresɪv/', 'adj.', '好斗的；积极进取的', 'He is too aggressive in meetings.', '他在会议上过于咄咄逼人。', 'aggressive marketing 积极的营销', 'ag(向) + gress(走) + ive → 一味向前'],
  ['alternative', '/ɔːlˈtɜːnətɪv/', 'n./adj.', '替代方案；可替代的', 'We have no alternative but to wait.', '我们别无选择只能等待。', 'an alternative to …的替代方案', 'alter(改变) + native → 可改变的'],
  ['ambitious', '/æmˈbɪʃəs/', 'adj.', '有雄心的', 'She is ambitious and hard-working.', '她既有抱负又勤奋。', 'an ambitious plan 雄心勃勃的计划', 'ambi(四处) + itious → 渴望四处闯'],
  ['analyze', '/ˈænəlaɪz/', 'v.', '分析', 'Let us analyze the cause of the error.', '让我们分析一下错误原因。', 'analyze data 分析数据', 'ana(彻底) + lyze(分解) → 分解开来'],
  ['anticipate', '/ænˈtɪsɪpeɪt/', 'v.', '预料；期待', 'We anticipate a rise in prices.', '我们预计价格会上涨。', 'anticipate difficulties 预见困难', 'anti(前) + cip(取) + ate → 提前取'],
  ['apparent', '/əˈpærənt/', 'adj.', '明显的；表面的', 'It became apparent that he was lying.', '显然他在撒谎。', 'it is apparent that 显然…', 'ap + par(出现) + ent → 看得出来'],
  ['appeal', '/əˈpiːl/', 'v./n.', '呼吁；吸引力', 'The idea appealed to young people.', '这个想法对年轻人有吸引力。', 'appeal to 对…有吸引力', 'ap + peal(推) → 把人拉过来'],
  ['appreciate', '/əˈpriːʃieɪt/', 'v.', '欣赏；感激', 'I really appreciate your help.', '非常感谢你的帮助。', 'appreciate doing 感谢做…', 'ap + preci(价值) + ate → 认可价值'],
  ['approach', '/əˈprəʊtʃ/', 'n./v.', '方法；接近', 'We need a new approach to this problem.', '我们需要解决这个问题的新方法。', 'an approach to …的方法', 'ap + proach(近) → 靠近'],
  ['appropriate', '/əˈprəʊpriət/', 'adj.', '恰当的', 'Jeans are not appropriate for the party.', '牛仔裤不适合那个聚会。', 'be appropriate for 适合于', 'ap + propri(适当) + ate'],
  ['approve', '/əˈpruːv/', 'v.', '批准；赞成', 'The board approved the budget.', '董事会批准了预算。', 'approve of 赞成', 'ap + prove(证明) → 证明可行'],
  ['arbitrary', '/ˈɑːbɪtrəri/', 'adj.', '任意的；专断的', 'The decision seemed arbitrary.', '这个决定显得很武断。', 'an arbitrary choice 随意的选择', 'arbiter(仲裁人) → 由人说了算'],
  ['assess', '/əˈses/', 'v.', '评估；估价', 'Teachers assess students every term.', '老师每学期评估学生。', 'assess the impact 评估影响', 'as + sess(坐) → 坐下评判'],
  ['assign', '/əˈsaɪn/', 'v.', '分配；布置', 'The teacher assigned us a new task.', '老师给我们布置了新任务。', 'assign sth to sb 把…分配给某人', 'as + sign(标记) → 标记归属'],
  ['assume', '/əˈsjuːm/', 'v.', '假定；承担', 'Let us assume the report is true.', '我们假定这份报告属实。', 'assume responsibility 承担责任', 'as + sum(拿) + e → 拿过来当作'],
  ['attain', '/əˈteɪn/', 'v.', '达到；获得', 'He attained his goal at last.', '他最终实现了目标。', 'attain a level 达到水平', 'at + tain(抓住) → 抓住目标'],
  ['attribute', '/əˈtrɪbjuːt/', 'v./n.', '归因于；特质', 'She attributes her success to hard work.', '她把成功归功于努力。', 'attribute A to B 把 A 归因于 B', 'at + tribute(给予) → 把原因给…'],
  ['available', '/əˈveɪləbl/', 'adj.', '可获得的；有空的', 'Tickets are available online.', '票可在网上买到。', 'be available to sb 可供某人使用', 'a + vail(价值) + able → 有价值可用'],
  ['aware', '/əˈweə(r)/', 'adj.', '意识到的', 'I was not aware of the risk.', '我没有意识到这个风险。', 'be aware of 意识到', 'a + ware(留意) → 留心上'],
  ['bias', '/ˈbaɪəs/', 'n./v.', '偏见；使有偏见', 'The article showed a clear bias.', '这篇文章带有明显偏见。', 'bias against 对…的偏见', 'bi(二) + as → 偏向一边'],
  ['boost', '/buːst/', 'v./n.', '促进；提升', 'The policy boosted consumer spending.', '该政策刺激了消费支出。', 'boost confidence 增强信心', '想象被踢一脚向上推'],
  ['campaign', '/kæmˈpeɪn/', 'n.', '运动；战役', 'They launched an ad campaign.', '他们发起了一场广告活动。', 'launch a campaign 发起活动', 'camp(营地) + aign → 扎营出征'],
  ['capable', '/ˈkeɪpəbl/', 'adj.', '有能力的', 'She is capable of solving it alone.', '她有能力独自解决。', 'be capable of 能够', 'cap(抓) + able → 抓得住'],
  ['category', '/ˈkætəɡəri/', 'n.', '种类；类别', 'These books fall into three categories.', '这些书分为三类。', 'fall into a category 属于某类', 'cat(下) + egory → 归类'],
  ['cease', '/siːs/', 'v.', '停止；终止', 'The rain ceased at dawn.', '黎明时雨停了。', 'cease to do 不再做', 'cease ≈ stop 的正式用语'],
  ['challenge', '/ˈtʃælɪndʒ/', 'n./v.', '挑战；质疑', 'Starting a business is a real challenge.', '创业是真正的挑战。', 'face a challenge 面对挑战', '读音像" challenging!" 迎战'],
  ['circumstance', '/ˈsɜːkəmstəns/', 'n.', '情况；环境', 'Under no circumstances should you give up.', '无论如何你都不该放弃。', 'under no circumstances 决不', 'circum(周围) + stance(站) → 周围处境'],
  ['cite', '/saɪt/', 'v.', '引用；举例', 'He cited several studies in his essay.', '他在文章中引用了几项研究。', 'cite an example 举例', 'cite ≈ site 引用出处'],
  ['clarify', '/ˈklærəfaɪ/', 'v.', '澄清；阐明', 'Could you clarify your point?', '你能澄清一下你的观点吗？', 'clarify a matter 澄清事情', 'clar(清楚) + ify(使) → 使清楚'],
  ['coherent', '/kəʊˈhɪərənt/', 'adj.', '连贯的；有条理的', 'She gave a coherent explanation.', '她给出了条理清晰的解释。', 'a coherent argument 连贯的论证', 'co + her(粘) + ent → 粘在一起'],
  ['compensate', '/ˈkɒmpenseɪt/', 'v.', '补偿；弥补', 'Nothing can compensate for lost time.', '没有什么能弥补失去的时间。', 'compensate for 弥补', 'com + pens(称量) + ate → 称平'],
  ['competent', '/ˈkɒmpɪtənt/', 'adj.', '能胜任的', 'He is competent for the job.', '他能胜任这份工作。', 'be competent for 胜任…', 'compete(竞争) + ent → 竞争得起的'],
  ['comprehensive', '/ˌkɒmprɪˈhensɪv/', 'adj.', '全面的；综合的', 'We need a comprehensive survey.', '我们需要一次全面的调查。', 'a comprehensive analysis 全面分析', 'com + prehens(抓住) + ive → 全抓住'],
  ['concentrate', '/ˈkɒnsntreɪt/', 'v.', '集中；专注', 'It is hard to concentrate in the noise.', '嘈杂中很难集中注意力。', 'concentrate on 专注于', 'con + centr(中心) + ate → 聚到中心'],
  ['conclude', '/kənˈkluːd/', 'v.', '得出结论；结束', 'The study concluded that sleep matters.', '研究得出结论：睡眠很重要。', 'conclude with 以…结束', 'con + clud(关闭) + e → 合上→定论'],
  ['conduct', '/kənˈdʌkt/', 'v./n.', '实施；行为', 'They conducted a survey last month.', '他们上月进行了一项调查。', 'conduct a study 进行研究', 'con + duct(引导) → 引导进行'],
  ['confirm', '/kənˈfɜːm/', 'v.', '确认；证实', 'Please confirm your booking by phone.', '请电话确认您的预订。', 'confirm a reservation 确认预订', 'con + firm(坚定) → 确定下来'],
  ['conflict', '/ˈkɒnflɪkt/', 'n./v.', '冲突；抵触', 'His story conflicts with the facts.', '他的说法与事实相矛盾。', 'conflict with 与…冲突', 'con + flict(打) → 打在一起'],
  ['consequence', '/ˈkɒnsɪkwəns/', 'n.', '后果；重要性', 'He must accept the consequences.', '他必须承担后果。', 'as a consequence of 由于', 'con + sequ(跟随) + ence → 跟着来的'],
  ['considerable', '/kənˈsɪdərəbl/', 'adj.', '相当大的', 'The project saved a considerable amount.', '该项目节省了一大笔钱。', 'a considerable number of 相当多的', 'consider(考虑) + able → 值得考虑的量'],
  ['consist', '/kənˈsɪst/', 'v.', '组成；在于', 'The team consists of ten members.', '团队由十名成员组成。', 'consist of 由…组成', 'con + sist(站) → 站在一起'],
  ['constant', '/ˈkɒnstənt/', 'adj.', '不断的；恒定的', 'He is under constant pressure.', '他一直处于压力之下。', 'constant change 不断变化', 'con + stant(站) → 一直站着'],
  ['constitute', '/ˈkɒnstɪtjuːt/', 'v.', '构成；设立', 'Women constitute half the staff.', '女性占员工的一半。', 'constitute a threat 构成威胁', 'con + stitute(建立) → 建起来'],
  ['consume', '/kənˈsjuːm/', 'v.', '消耗；消费', 'This machine consumes less energy.', '这台机器耗能更少。', 'consume energy 消耗能量', 'con + sum(拿) + e → 全拿走'],
  ['contemporary', '/kənˈtemprəri/', 'adj./n.', '当代的；同时代的人', 'She studies contemporary art.', '她研究当代艺术。', 'contemporary with 与…同时代', 'con + tempor(时间) + ary → 同时代'],
  ['contradict', '/ˌkɒntrəˈdɪkt/', 'v.', '反驳；与…矛盾', 'The two reports contradict each other.', '两份报告相互矛盾。', 'contradict oneself 自相矛盾', 'contra(反) + dict(说) → 说反话'],
  ['contribute', '/kənˈtrɪbjuːt/', 'v.', '贡献；促成', 'Exercise contributes to good health.', '运动有助于健康。', 'contribute to 有助于／促成', 'con + tribute(给予) → 共同给予'],
  ['controversial', '/ˌkɒntrəˈvɜːʃl/', 'adj.', '有争议的', 'It remains a controversial issue.', '这仍是个有争议的问题。', 'a controversial decision 争议性决定', 'contro(反) + vers(转) + ial'],
  ['convention', '/kənˈvenʃn/', 'n.', '惯例；大会', 'He broke with social conventions.', '他打破了社会惯例。', 'by convention 按惯例', 'con + vent(来) + ion → 大家来约定']
]

const WORD_POOL = RAW.map(function (r, i) {
  return {
    seq: i + 1,
    word: r[0],
    phonetic: r[1],
    pos: r[2],
    meaning: r[3],
    example: r[4],
    exampleCn: r[5],
    collocation: r[6],
    mnemonic: r[7]
  }
})

module.exports = { WORD_POOL: WORD_POOL, RAW: RAW }
