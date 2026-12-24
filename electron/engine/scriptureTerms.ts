// One vocabulary for BSB, the reviewed search descriptions and spoken queries.
// Preserve the original string for direct quotations, negation and source requests.
const ignore = new Set((
  'a about actually after again all also and another any anybody are as at back because been before being ' +
  'book books both but by can chapter church could did do does down ehn even every everybody first for from ' +
  'gave going got had has have he her him himself his how i if in into is it its just know let letter ' +
  'like look lord man many may me might much must my need never new no nor not nothing now of on one only or ' +
  'other our out own people please put read really said same say says see she should show so some somebody ' +
  'something take than that the their them then there these they thing things this those though through time ' +
  'to too up us very was we well went were what when where which while who why will with would writer you your ' +
  'abeg oya abi amen hallelujah brethren pastor verse verses place bit line talk talking hear follow notice ' +
  'whole entire described describes want again right here called different find give even today goes comes ' +
  'come end every much way came tell tells told together mention since few anyone before god ' +
  'saying case still everybody everyone once men made makes alright okay erm ehn moment saying someone however ' +
  'whether probably exactly thing something left everything saying mean generally referring specific mean big'
).split(' '))

const families = [
  'abraham abram', 'sarah sarai', 'melchizedek melchizedec melchisedec melchisedek',
  'levi levites levite levitical', 'israel israelites israelite', 'philistine philistines',
  'egypt egyptian egyptians', 'babylon babylonians babylonian', 'jerusalem jerusalemite',
  'judah judean judeans', 'hebrew hebrews', 'jew jews jewish', 'gentile gentiles nations',
  'prophet prophets prophetic', 'disciple disciples', 'apostle apostles',
  'tenth tithe tithes tithing tenpercent', 'pay paid paying apportioned', 'collect collects received receive receives',
  'bless blessed blesses blessing blessings', 'bring brought brings bringing carrying', 'speak spoke speaks spoken speaking',
  'death die died dies dying dead', 'live lives living alive lived', 'permanent permanently continues continuing lasting',
  'forever everlasting eternally eternal', 'indestructible endless unending imperishable', 'intercede interceding intercedes intercession pleads plead pleading',
  'guarantee guarantees guarantor guaranteed surety', 'save saves saving saved salvation', 'complete completely uttermost',
  'change changed changing changes', 'oath swore sworn swearing swear swears', 'birth born unborn womb loins loin',
  'ancestor ancestors grandfather forefather forefathers', 'tribe tribes tribal', 'priest priests', 'priesthood priestly',
  'sacrifice sacrificed sacrifices offerings offering offers offer offered', 'order pattern likeness',
  'perfect perfected perfection', 'mean means meaning', 'serve served serving', 'sit sits sitting seated sat seat',
  'stand standing stands stood', 'repeat repeats repeated daily', 'prophet prophets', 'run runs running ran',
  'king kings', 'sin sins', 'enemy enemies', 'promise promises promised', 'weakness weaknesses',
  'descended descent descends', 'meet met meeting', 'strong strength', 'purify purification purified',
  'endure endurance enduring', 'witness witnesses', 'ascend ascended ascension', 'near approach nearness',
  'commandment command commands commandments', 'righteousness righteous', 'peace peaceful shalom',
  'create creation created creator maker possessor', 'heaven heavens', 'world earth',
  'follow followed following follows', 'carry carried carries', 'lead led leads leading', 'return returns returning returned',
  'water waters', 'sea ocean', 'slave slaves slavery enslaved bondage', 'wilderness desert',
  'journey journeys travelling traveling travels', 'build built building', 'rebuild rebuilt rebuilding',
  'house household', 'land country', 'mountain mount mountains', 'ark boat vessel', 'fruit fruits',
  'bread loaf loaves', 'fish fishes', 'feed feeds fed feeding', 'crowd crowds multitude',
  'mother mum', 'father dad fathers', 'son sons', 'brother brothers brethren', 'child children kids',
  'anoint anointed anoints anointing', 'shepherd shepherds', 'captivity captive captives exile exiled',
  'rescue rescued rescues deliver delivered delivers deliverance', 'cross crucified crucifixion',
  'raise raised rise rose arisen risen resurrection', 'weep wept weeping cry cried crying',
  'write writes wrote writing written', 'heal heals healing healed cure cured', 'blind blindness',
  'paralytic paralyzed paralysed', 'sight seeagain', 'sick sickness', 'leper lepers leprosy',
  'walk walking walked walks', 'throw threw thrown cast', 'lion lions', 'fire fiery burning',
  'prayer pray prayers praying prayed', 'love loving loved loves', 'forgive forgave forgiveness forgiven',
  'trust trusts trusting', 'faith believe believing believed believes', 'choose chose chosen',
  'comfort comforts comforted', 'teach teaching teaches taught', 'words word', 'work works deeds',
  'goodness good', 'joy rejoice rejoicing', 'wisdom wise', 'fight fought fighting', 'law laws',
  'test tested tempted temptations temptation', 'race running', 'confess confession confessing',
  'faithful faithfulness', 'unfaithful unfaithfulness', 'calling call calls', 'marry married marriage',
  'protect protected protection', 'honour honor', 'neighbour neighbor neighbours neighbors',
  'garment garments cloak robe', 'rich riches wealthy wealth', 'robber robbers thieves', 'road roadside',
  'worship worshipping worshiping worshipped', 'suffer suffered suffering sufferings', 'trial trials',
  'dream dreams dreamt dreamed', 'vision visions', 'dragon serpent snake', 'anchor anchored anchors',
  'judgment judgement judge judges judged', 'repent repentance repented', 'anger wrath angry',
  'discern discerns discerned discerning discernment distinguish distinguishes distinguishing',
  'request requests requested requesting',
  'swallow swallowed swallows swallowing', 'collect collected collecting collectors', 'stand stood',
  'help helped cared', 'beat beaten beating', 'lower lowered lowering', 'tear tore torn', 'pour poured',
  'prevented prevent prevents', 'receive receiving', 'descendant descendants posterity',
  'messenger messengers', 'see saw seen', 'eye eyes', 'curse curses cursed', 'name names named',
  'victory defeat defeated conquered', 'battle war wars', 'belong belongs belonged', 'rest rested rests',
  'ask asks asked asking', 'rain rains rained raining', 'sink sinking sinks sank sunk sinketh',
  'understand understands understood understanding', 'begin begins began beginning started',
  'count counts counted counting census numbered numbering', 'avenge avenged vengeance revenge',
  'reply replied replies', 'drink drinks drinking drank drunk', 'food eat eats eating ate eaten',
  'wait waited waiting waits', 'turn turns turned turning', 'clothe clothes clothed clothing',
  'mock mocks mocked mocking scoffer scoffers', 'idol idols idolatry',
  'ruin ruins ruined', 'lips lip', 'shine shining shone',
  'send sends sent sending', 'reward rewards rewarded', 'mercy mercies merciful',
  'buy buys bought purchasing purchase', 'plant plants planted planting', 'fall fell fallen falling falls',
  'plan plans planned planning', 'remember remembers remembered remembering', 'answer answered answers answering',
  'finish finished finishes finishing', 'stop stops stopped stopping',
  'lifted lift lifts lifting', 'weep weeps',
  'wound wounds wounded piercing pierced', 'seal seals sealed', 'trouble troubled troubles',
  'armour armor', 'arm arms', 'worker workers labourers laborers', 'lose loses lost losing',
  'forget forgets forgot forgotten',
  'hard harden hardened hardening', 'touch touched touches touching handle handling handled',
  'hate hated hates hating hatred', 'justified justify justification', 'upright straight',
  'shear shearer shearers sheared shearing', 'silent silence quietly quiet', 'piece pieces fragments',
  'waste wastes wasted wasting', 'lie lied lies lying', 'mouth mouths', 'quarrel quarrels scuffle quarrelling',
  'orphan orphans fatherless', 'sheaf sheaves bundle bundles', 'distance distant afar faraway',
  'embrace hugged embraces embraced', 'paralytic cripple crippled', 'child baby babies infant infants',
  'document decree decrees', 'gather gathers gathering gathered glean gleaning gleaned',
  'basket baskets', 'reeds reed', 'spare spared spares', 'kill kills killing killed',
  'five 5','two 2','three 3','four 4','seven 7','forty 40','twelve 12','thousand 1000',
]
const alias = new Map<string,string>()
for (const group of families) {
  const [root,...related] = group.split(' ')
  for (const value of [root,...related]) if (!alias.has(value)) alias.set(value,root)
}

export const normal = (text: string) => text.toLowerCase().replace(/[’']s\b/g,'').replace(/[’']/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim()

export function terms(text: string): Set<string> {
  const result = new Set<string>()
  const words = normal(text).replace(/\bfor ever\b/g,'forever').replace(/\b(?:ten|10) per ?cent\b/g,'tenpercent')
    .replace(/\bholy ghost\b/g,'holy spirit')
  for (const word of words.split(' ')) {
    if (ignore.has(word)) continue
    const t = alias.get(word) ?? (word.length>4 && /[^siu]s$/.test(word) && !['moses','hades','james','amos','titus','acts'].includes(word) ? word.slice(0,-1) : word)
    if (t.length>=3 && !ignore.has(t)) result.add(t)
  }
  if (/\b(?:no|without|nobody|never)\b(?: \w+){0,6} oath\b/.test(words)) result.add('without-oath')
  if (/\b(?:again and again|day after day|every day)\b/.test(words)) result.add('repeat')
  if (/\b(?:once for all|offered (?:himself )?once|one sacrifice)\b/.test(words)) result.add('single-offer')
  if (/\b(?:not|wont|never) (?:go back|change|take it back)\b/.test(words)) result.add('irrevocable')
  if (/\b(?:right hand|right side)\b/.test(words)) result.add('right-hand')
  if (/\b(?:the grave|tomb) (?:was )?empty\b/.test(words)) result.add('raise')
  if (/\b(?:not going to|will never|wont) change\b/.test(words)) result.add('irrevocable')
  if (/\b(?:talking|speaking|spoken) (?:with|to) them\b/.test(words)) result.add('speak')
  if (/\b(?:taken|lifted|carried|went) up (?:into|to) heaven\b/.test(words)) result.add('ascend')
  if (/\b(?:save|saves|saving) (?:\w+ ){0,3}(?:completely|uttermost|fully)\b/.test(words)) result.add('complete-salvation')
  if (/\b(?:priest|priests|priesthood)\b/.test(words) && /\b(?:die|died|death|dying)\b/.test(words)) result.add('mortal-priests')
  if (/\b(?:was|were|is|are) (?:thrown|cast)\b/.test(words)) result.add('throw')
  if (/\b(?:the just|just man)\b/.test(words)) result.add('righteousness')
  // Keep the moral comparison together. "Right" alone often means direction
  // in speech, and a request to tell something is not necessarily discernment.
  if (/\b(?:right (?:and|from) wrong|good (?:and|from) evil)\b/.test(words)) {
    result.add('good-and-evil')
    if (/\b(?:tell|telling|distinguish|discern|judge|decide|difference)\b/.test(words)) result.add('discern')
  }
  if (/\b(?:long way (?:off|away)|far (?:off|away))\b/.test(words)) result.add('distance')
  if (/\barms? (?:around|round)\b/.test(words)) result.add('embrace')
  if (/\b(?:couldnt|could not|unable to|cannot|cant) walk\b/.test(words)) result.add('paralytic')
  if (/\b(?:not kill|spare \w+ life)\b/.test(words)) result.add('spare')
  return result
}

const errands = /\b(?:ushers?|stewards?|bus|transport|parking|overflow|refund|rehearsal|choir|microphone|projector|bakery|school|estate|registration|customer|contract|naira|saturday|sunday morning|tea break|sound check|yesterday|after (?:the )?service|last (?:week|month|night)|my (?:shop|business|office|uncle|father|friend|mother|wife|brother|sister|husband|pastor|boss|family)|phone|doctor|diet|ambulance|inmates?|mowed|send money|each month|missionaries)\b/i
const devotion = /\b(?:our pastor|our bishop|our new priest|our father in the lord|ushers?|the ordination|in the car park|everyone on earth|answer you tonight|(?:he|she|they|someone|somebody) (?:just )?(?:told|texted|called|asked|emailed) (?:me|us))\b/i
export const textual = /\b(?:bible|scripture|passage|quote|verse|chapter|the writer|the letter|prophecy|parable|it is written)\b/i
export const ordinary = (s:string) => (errands.test(s) || devotion.test(s)) && !textual.test(s)
export const broadBook = /\b(?:(?:whole|entire|which|what) (?:book|letter|epistle|gospel|collection)|which of (?:the |these )?(?:\w+ )?(?:books|letters|epistles|gospels)|book of|the book that|the book where|one letter|letter that|throughout (?:the|that) (?:letter|book)|from start to finish|from beginning to end)\b/i
export const broadChapter = /\b(?:(?:what|which|whole|entire) chapter|the chapter (?:where|that|about)|chapter that|long argument|whole argument|throughout the chapter|start of the chapter)\b/i
export const generalBook = /\b(?:books?|epistles?|letters?|gospels?|collection|prophecy|writing)\b/i
export const backRef = /\b(?:he|him|his|she|her|their|them|they|those|that|it|there|earlier|original|back|same|again|next|instead|another)\b/i
export const recall = /\b(?:original\w*|the source|first said|quoted? from|quoting from|back to|return to|there instead|earlier|first account|story itself)\b/i
export const narration = /\b(?:account|event|story|meeting|narrative|happened|encounter|actual day|scene)\b/i
export const letter = /\b(?:letter|epistle|writer|author|explains?|explanation|exposition|argues?|(?:the|his|that|this|whole|long) argument|reasoning|conclusion|draws|interprets?)\b/i
export const lyric = /\b(?:song|songs|sang|psalm|psalms|psalmist|poet|hymn|david s own)\b/i
export const prophetic = /\b(?:prophecy|prophet|prophets|prophesied|foretold|prediction)\b/i
