// Synthetic data only. Never reads or copies a user's inventory.
import {DatabaseSync} from 'node:sqlite';
import {empty} from '../engine.js';
import {rmSync} from 'node:fs';
const file=process.argv[2];if(!file)throw Error('Provide a disposable fixture output path');
const s=empty();delete s.progressionVersion;delete s.treasure;
function reel(id,name,attribute,job,skill){return {url:'https://example.invalid/reel/'+id,mission:{identity:{name,kind:'actionable',objective:'Complete the sample adventure'},requirements:{difficulty:2,safety:'clear',active_minutes:{minimum:15,maximum:30}},progression:{primary_attribute:attribute,secondary_attributes:[],job_ids:[job],skill_ids:[skill]}}}}
const active=reel('bake','Bake cinnamon rolls','manual',1,11),completed=reel('paint','Paint a watercolor','creative',2,22),next=reel('crochet','Learn to crochet','manual',3,33);
const uncertain=reel('safety','Try a paper collage','creative',2,22);
uncertain.mission.requirements.safety='unknown';
const inspiration=reel('inspiration','Cozy studio inspiration','creative',2,22);
inspiration.mission.identity.kind='inspirational';inspiration.mission.identity.objective=null;
s.reels=[next,completed,active,uncertain,inspiration];s.active=[{...active,id:1}];s.history=[{...completed,id:2,before:'Try a new color palette.',memories:[{value:'Mixed a soft blue.',at:'2026-01-01T12:00:00Z'}],after:'I enjoyed painting slowly.',outcome:'success',difficulty:2,independence:'independent',xp:100,gains:{attributes:{creative:100},jobs:{2:100}},finished_at:new Date().toISOString()}];
s.excluded=[completed.url];s.xp=420;s.attributes={social:40,physical:60,creative:120,intellectual:80,manual:320};s.jobs={1:220,2:100};s.mastery={11:{attempts:2,evidence:1.2},22:{attempts:1,evidence:.7}};s.taxonomy={job:{1:'Baker',2:'Artist',3:'Crafter'},skill:{11:'Dough kneading',22:'Watercolor painting',33:'Crochet stitches'}};s.nextId=3;s.balance=2;s.progress=2;
rmSync(file,{force:true});const db=new DatabaseSync(file);db.exec('CREATE TABLE game (id INTEGER PRIMARY KEY,state TEXT NOT NULL)');const insert=db.prepare('INSERT INTO game VALUES (?,?)');insert.run(1,JSON.stringify(s));const sandbox=structuredClone(s),other=reel('wind-chime','Choose a wind chime','manual',3,33);sandbox.reels.push(other);sandbox.active.push({...other,id:3});sandbox.nextId=4;sandbox.balance=1;insert.run(2,JSON.stringify(sandbox));db.close();
