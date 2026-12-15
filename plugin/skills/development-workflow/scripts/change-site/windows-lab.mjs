// Run explicitly with node windows-lab.mjs. This exercises a disposable
// WinForms fixture, not an installed application or the user's desktop.
import {spawnSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'

const program=String.raw`
using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;

static class WindowLab {
  [STAThread]
  static int Main(string[] args) {
    try {
      using (var window = new Form())
      using (var menu = new MenuStrip())
      using (var value = new TextBox())
      using (var save = new ToolStripMenuItem("Save")) {
        window.StartPosition = FormStartPosition.Manual;
        window.Location = new Point(-32000, -32000);
        window.ShowInTaskbar = false;
        window.Controls.Add(value);
        window.Controls.Add(menu);
        window.MainMenuStrip = menu;
        menu.Items.Add(save);
        // Force native handles without ever showing a window or taking focus.
        if (window.Handle == IntPtr.Zero || menu.Handle == IntPtr.Zero || window.Visible) return 2;
        if (window.MainMenuStrip.Items[0] != save || save.Owner != menu) return 3;
        int clicks = 0;
        save.Click += delegate {
          clicks++;
          File.WriteAllText("value.txt", value.Text);
        };
        if (args.Length == 2 && args[0] == "save") {
          value.Text = args[1];
          save.PerformClick();
          if (clicks != 1 || !File.Exists("value.txt")) return 4;
        } else if (args.Length == 1 && args[0] == "reopen") {
          value.Text = File.ReadAllText("value.txt");
          if (clicks != 0) return 5;
          File.WriteAllText("reopened.txt", value.Text);
          File.WriteAllText("runtime.txt", Environment.Version.ToString());
        } else return 6;
      }
      return 0;
    } catch (Exception ex) {
      File.WriteAllText("failure.txt", ex.GetType().Name);
      return 7;
    }
  }
}`

export function windowsLab(){
 const report={target:'windows',host:process.platform,arch:process.arch,runtime:'WinForms',
  scope:'Disposable offscreen sample, programmatic click and file storage across two processes.',
  checks:{},unverified:['visible interaction','installer','signing','distribution','production application']}
 if(process.platform!=='win32')return {...report,status:'skipped',reason:'Requires Windows and .NET Framework.'}
 const framework=join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET')
 const compiler=['Framework64','Framework'].map(dir=>join(framework,dir,'v4.0.30319','csc.exe')).find(path=>existsSync(path))
 if(!compiler)return {...report,status:'skipped',reason:'The .NET Framework v4 compiler is unavailable.'}
 const parent=realpathSync(tmpdir()),root=mkdtempSync(join(parent,'genora-windows-'))
 const executable=join(root,'package','WindowLab.exe')
 const read=file=>readFileSync(join(root,file),'utf8').replace(/^\uFEFF/,'')
 function run(step,exe,args){
  const result=spawnSync(exe,args,{cwd:root,windowsHide:true,timeout:30000,encoding:'utf8',stdio:['ignore','pipe','pipe']})
  if(result.error||result.status!==0){
   const reason=existsSync(join(root,'failure.txt'))?read('failure.txt'):result.error?.code||
    /(?:error|fatal error) (CS\d+)/i.exec(result.stdout||'')?.[1]||'exit '+result.status
   throw Error(step+' failed ('+reason+')')
  }
 }
 try{
  mkdirSync(join(root,'package'))
  writeFileSync(join(root,'WindowLab.cs'),program,{flag:'wx'})
  const refs=['System','System.Drawing','System.Windows.Forms'].map(name=>'/reference:'+join(dirname(compiler),name+'.dll'))
  run('Compilation',compiler,['/nologo','/noconfig','/target:winexe','/out:'+executable,...refs,'WindowLab.cs'])
  const bytes=readFileSync(executable)
  if(bytes.length<2||bytes.toString('ascii',0,2)!=='MZ')throw Error('Expected a Windows executable.')
  report.artifact={name:basename(executable),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
   format:'Windows .NET Framework executable',retained:false}
  report.checks.build=true
  const marker=randomUUID()
  run('Save',executable,['save',marker])
  Object.assign(report.checks,{window:true,menu:true,click:true})
  if(read('value.txt')!==marker)throw Error('Unexpected persisted value.')
  report.checks.persistence=true
  run('Reopen',executable,['reopen'])
  if(read('reopened.txt')!==marker)throw Error('The second process did not recover the original value.')
  report.checks.reopen=true
  report.clr=read('runtime.txt')
  return {...report,status:'passed'}
 }catch(error){
  return {...report,status:'failed',reason:error.code||error.message}
 }finally{
  if(dirname(root)===parent&&basename(root).startsWith('genora-windows-')&&realpathSync(root)===root)
   rmSync(root,{recursive:true,force:true,maxRetries:3})
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=windowsLab()
 console.log(JSON.stringify(result))
 if(result.status==='failed')process.exitCode=1
}
