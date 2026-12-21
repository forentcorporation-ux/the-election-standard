import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const html=name=>readFileSync('dist/'+name+'.html','utf8');
const articles=JSON.parse(readFileSync('content/news.json','utf8'));

test('Published articles have captioned covers and descriptive alternatives',()=>{
 for(const article of articles){
  assert.ok(article.imageAlt?.trim(),article.slug);
  assert.ok(article.caption?.trim(),article.slug);
  assert.doesNotMatch(article.caption,/supplied for this article/i);
  const body=html('news-'+article.slug);
  assert.match(body,/<figcaption>[^<]+<\/figcaption>/);
  assert.ok(body.includes(article.cover),article.slug);
 }
});
test('Superseded article photos are excluded from the public build',()=>{
 for(const name of ['images.jpg','texas-2026-election-cover.webp','van-hollen-schumer-senate-leadership.jpg']){
  assert.equal(existsSync('dist/uploads/'+name),false);
 }
});
test('Greg Ashby bylines lead to the volunteer bio',()=>{
 assert.match(html('about'),/id="greg-ashby"[^>]*><h2>Greg Ashby, volunteer reporter/);
 for(const article of articles.filter(a=>a.author==='Greg Ashby')){
  assert.ok(html('news-'+article.slug).includes('href="/about#greg-ashby"'),article.slug);
 }
});
