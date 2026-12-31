package kz.nodefora.mobile

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException

internal class AppViewModel(app:Application):AndroidViewModel(app) {
 private val api=Services.api(app)
 var workspace by mutableStateOf<Workspace?>(null);private set
 var loading by mutableStateOf(false);private set
 var initialized by mutableStateOf(false);private set
 var error by mutableStateOf<String?>(null);private set
 var info by mutableStateOf<String?>(null);private set
 var guest by mutableStateOf(false);private set
 var dark by mutableStateOf(Services.prefs(app).getBoolean("dark",true));private set
 var notices by mutableStateOf(Notices.enabled(app));private set
 var messages by mutableStateOf<List<Chat>>(emptyList());private set
 var chatProject by mutableStateOf<String?>(null);private set
 var chatLoading by mutableStateOf(false);private set
 var taskComments by mutableStateOf<List<TaskComment>>(emptyList());private set
 private var taskJob:Job?=null
 private var chatJob:Job?=null
 private var generation=0
 init {
  if(api.hasSession()) refresh(true) else initialized=true
 }
 fun updateTheme(value:Boolean){dark=value;Services.prefs(getApplication()).edit().putBoolean("dark",value).apply()}
 fun updateNotices(value:Boolean){notices=value;Notices.configure(getApplication(),value&&workspace?.me!=null)}
 fun dismissMessage(){error=null;info=null}
 private fun describe(t:Throwable)=when(t){is LoginRequired,is MemberRequired,is ApiFailure,is DataSaved->t.message.orEmpty();is IOException->"Нет связи с сервером. Проверьте интернет и повторите.";is IllegalArgumentException,is java.time.DateTimeException->"Проверьте введённые данные.";else->"Не удалось выполнить запрос. Повторите."}
 private fun onError(t:Throwable){error=describe(t);if(t is LoginRequired||t is MemberRequired){generation++;workspace=null;guest=false;messages=emptyList();chatProject=null;taskComments=emptyList();Notices.cancel(getApplication())}}
 fun login(email:String,password:String){
  launch({api.login(email,password)},{w->guest=false;workspace=w;Notices.update(getApplication(),w.unread.values.sum(),true);if(notices)Notices.configure(getApplication(),true)})
 }
 fun publicMode(){guest=true;refresh(false)}
 fun refresh(auth:Boolean=workspace?.me!=null||api.hasSession()){
  launch({api.workspace(auth)},{w->workspace=w;guest=w.me==null;Notices.update(getApplication(),w.unread.values.sum(),true)})
 }
 private fun <T> launch(block:()->T, success:(T)->Unit) {
  if(loading)return
  loading=true;error=null;info=null
  val seq=generation
  viewModelScope.launch {
   try{val value=withContext(Dispatchers.IO){block()};if(seq==generation)success(value)}
   catch(t:Throwable){if(seq==generation && t !is kotlinx.coroutines.CancellationException)onError(t)}
   finally{loading=false;initialized=true}
  }
 }
 fun logout(){
  generation++;chatJob?.cancel();taskJob?.cancel();messages=emptyList();chatProject=null;taskComments=emptyList();workspace=null;guest=false;error=null;info=null
  Notices.cancel(getApplication())
  viewModelScope.launch{val revoked=withContext(Dispatchers.IO){api.logout()};info=if(revoked)"Вы вышли из аккаунта." else "Локальный сеанс удалён. Серверное завершение сеанса не подтверждено."}
 }
 fun closeGuest(){generation++;workspace=null;guest=false;error=null}
 fun openChat(slug:String){if(chatProject!=slug){messages=emptyList();chatProject=slug};loadChat(slug)}
 fun closeChat(){chatJob?.cancel();chatProject=null;messages=emptyList();chatLoading=false}
 fun loadChat(slug:String,older:Boolean=false){
  if(chatLoading||workspace?.me==null||chatProject!=slug)return
  chatLoading=true;val seq=generation
  val cursor=if(older)messages.firstOrNull()?.id else null
  chatJob=viewModelScope.launch{
   try {
    val result=withContext(Dispatchers.IO){val m=api.chat(slug,cursor);if(!older)api.markChat(slug,m.lastOrNull()?.id?:0);m to api.unread()}
    if(chatProject==slug&&seq==generation){
     messages=if(older)(result.first+messages).distinctBy{it.id}.sortedBy{it.id}else (messages+result.first).distinctBy{it.id}.sortedBy{it.id}
     workspace=workspace?.copy(unread=result.second);Notices.update(getApplication(),result.second.values.sum(),true)
    }
   }catch(t:Throwable){if(seq==generation&&t !is kotlinx.coroutines.CancellationException)onError(t)}finally{if(chatProject==slug)chatLoading=false}
  }
 }
 fun sendChat(slug:String,text:String,after:()->Unit){launch({api.sendChat(slug,text)},{after();info="Сообщение отправлено";loadChat(slug)})}
 fun openTask(id:String){taskJob?.cancel();taskComments=emptyList();val seq=generation;taskJob=viewModelScope.launch{try{val result=withContext(Dispatchers.IO){api.taskComments(id)};if(seq==generation)taskComments=result}catch(t:Throwable){if(seq==generation&&t !is kotlinx.coroutines.CancellationException)onError(t)}}}
 fun updateTask(id:String,status:String,done:()->Unit){mutate({api.taskStatus(id,status)},done)}
 fun addTask(project:String,title:String,desc:String,assignee:String?,done:()->Unit){mutate({api.createTask(project,title,desc,assignee)},done)}
 fun addComment(id:String,text:String,done:()->Unit){launch({api.addTaskComment(id,text)},{done();openTask(id);info="Комментарий добавлен"})}
 fun addPatch(project:String,version:String,title:String,body:String,date:String,id:String?,done:()->Unit){mutate({api.patch(project,version,title,body,date,id)},done)}
 fun deletePatch(id:String,done:()->Unit){mutate({api.deletePatch(id)},done)}
 fun projectStatus(slug:String,version:String,stage:String,done:()->Unit){mutate({api.projectStatus(slug,version,stage)},done)}
 fun saveProfile(name:String,bio:String,done:()->Unit){mutate({api.saveProfile(name,bio)},done)}
 private fun mutate(action:()->Unit,done:()->Unit){
  launch({action();try{api.workspace(true)}catch(t:Throwable){throw DataSaved(t)}},{w->workspace=w;done();info="Изменения сохранены"})
 }
 private class DataSaved(cause:Throwable):Exception("Изменение сохранено, но обновить экран не удалось. Обновите данные.",cause)
}
