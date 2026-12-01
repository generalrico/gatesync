import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
mkdirSync('test-results',{recursive:true});
const result=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--reporter=default','--reporter=json','--outputFile.json=test-results/vitest.json'],{stdio:'inherit'});
try {
 const data=JSON.parse(readFileSync('test-results/vitest.json','utf8'));
 const cases=data.testResults.flatMap(file=>file.assertionResults);
 const text=['# GateSync automated test report','',`Generated: ${new Date().toISOString()}`,'',`Tests: ${data.numPassedTests} passed, ${data.numFailedTests} failed, ${data.numPendingTests ?? 0} pending.`,'','| Test | Result |','| --- | --- |',...cases.map(t=>`| ${t.fullName.replaceAll('|','/')} | ${t.status} |`),'','This report covers automated data integrity tests. Browser smoke checks and physical-device checks are documented in VALIDATION.md.',''].join('\n');
 writeFileSync('report.md',text);
 console.log('\nWrote report.md');
} catch (error) {console.error('Could not write test report:',error.message);process.exitCode=1;}
if (result.status !== 0) process.exitCode=result.status ?? 1;
