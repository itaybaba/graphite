import {native, saveFile} from './native.js';

// Hands the person a text file to keep. False when they changed their mind.
export async function saveText(filename,text) {
  // An artifact can't start a download by itself. It asks Claude to save the file.
  if (window.claude?.use) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) throw Error('Downloads unavailable');
    await downloads.save({filename,data:text});
    return true;
  }
  // The Android app asks the phone where to put the file.
  if (native) return saveFile(filename,text);
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  return true;
}
