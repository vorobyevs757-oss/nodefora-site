package kz.nodefora.mobile

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.TimeUnit

internal const val BASE = "https://bzpfoasmyieiuwaxevnt.supabase.co"
internal const val PUBLIC_KEY = "sb_publishable_V3qbfr4RXyp1upEKoOePPQ_pkd8i24x"
internal fun JSONObject.str(name: String): String = if (isNull(name)) "" else optString(name)
internal fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
internal fun JSONArray.strings(): List<String> = (0 until length()).mapNotNull { if (isNull(it)) null else optString(it) }
internal fun json(vararg data: Pair<String, Any?>) = JSONObject().apply { data.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) } }
internal data class Session(val access: String, val refresh: String, val expiresAt: Long, val userId: String, val email: String) {
 companion object {
  fun fromAuth(j: JSONObject, now: Long): Session {
   val u = j.getJSONObject("user")
   return Session(j.getString("access_token"),j.getString("refresh_token"),
    j.optLong("expires_at", now + j.optLong("expires_in",3600)),u.getString("id"),u.str("email"))
      .also { require(it.access.isNotBlank() && it.refresh.isNotBlank() && it.userId.isNotBlank()) }
  }
  fun fromJson(j: JSONObject) = Session(j.getString("access"),j.getString("refresh"),j.getLong("expiresAt"),j.getString("userId"),j.str("email"))
 }
 fun encode() = json("access" to access,"refresh" to refresh,"expiresAt" to expiresAt,"userId" to userId,"email" to email)
 // Never include secrets in diagnostics.
 override fun toString() = "Session(redacted)"
}
internal interface SessionStore { fun load(): Session?; fun save(session: Session); fun clear() }
internal data class HttpResult(val code: Int, val body: String)
internal interface Transport { fun execute(method:String,path:String,bearer:String?,body:JSONObject?,prefer:String? = null):HttpResult }
internal class HttpsTransport: Transport {
 private val client = OkHttpClient.Builder().connectTimeout(12,TimeUnit.SECONDS).readTimeout(25,TimeUnit.SECONDS)
  .writeTimeout(20,TimeUnit.SECONDS).callTimeout(35,TimeUnit.SECONDS).followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build()
 override fun execute(method:String,path:String,bearer:String?,body:JSONObject?,prefer:String?):HttpResult {
  require(path.startsWith("/auth/v1/") || path.startsWith("/rest/v1/"))
  val b = Request.Builder().url(BASE+path).header("apikey",PUBLIC_KEY).header("Accept","application/json")
  bearer?.let { b.header("Authorization","Bearer "+it) }
  prefer?.let { b.header("Prefer",it) }
  val payload=if(method in listOf("POST","PATCH","PUT")) (body?.toString()?:"{}").toRequestBody("application/json; charset=utf-8".toMediaType()) else null
  client.newCall(b.method(method,payload).build()).execute().use { r ->
   // Bound response to avoid exhausting device memory on unexpected content.
   val source=r.body?.source()
   val response=if(source==null) "" else { val sink=okio.Buffer(); var n:Long; var total=0L
     while(true){ n=source.read(sink,8192); if(n<0)break; total+=n; if(total>8*1024*1024)throw IllegalStateException("Ответ сервера слишком большой") }; sink.readUtf8() }
   return HttpResult(r.code,response)
  }
 }
}
internal class ApiFailure(val status: Int, message: String): Exception(message)
internal class LoginRequired: Exception("Сеанс завершён. Войдите заново.")
internal class MemberRequired: Exception("Доступ к рабочему кабинету только для действующих участников NODEFORA.")
internal data class Person(val id:String,val name:String,val role:String,val active:Boolean)
internal data class Project(val slug:String,val name:String,val description:String,val leadIds:List<String>,val public:Boolean)
internal data class Patch(val id:String,val project:String,val version:String,val title:String,val body:String,val author:String,val date:String)
internal data class ProjectState(val project:String,val version:String,val stage:String)
internal data class Task(val id:String,val project:String,val title:String,val description:String,val assignee:String,val status:String,val link:String)
internal data class Chat(val id:Long,val author:String,val body:String,val at:String)
internal data class TaskComment(val author:String,val body:String,val at:String)
internal data class TeamLink(val project:String,val name:String,val lead:Boolean)
internal data class Profile(val name:String,val bio:String)
internal data class Workspace(val me:Person?,val email:String,val projects:List<Project>,val patches:List<Patch>,
 val states:List<ProjectState>,val tasks:List<Task>,val people:List<Person>,val participants:Map<String,List<String>>,
 val publicTeam:List<TeamLink>,val unread:Map<String,Long>,val profile:Profile?) {
 fun projectName(slug:String)=projects.firstOrNull{it.slug==slug}?.name?:slug
 fun memberName(id:String)=people.firstOrNull{it.id==id}?.name?:"Участник"
 fun isLead(project:Project)=me?.id?.let{it in project.leadIds}==true
}
internal val TASK_STATUSES=linkedMapOf("todo" to "К работе","in_progress" to "В работе","review" to "На проверке","done" to "Готово")
internal fun Person.label()=when(role){"owner"->"Владелец";"lead"->"Ведущий";"developer"->"Разработчик";else->role}
internal object DataCodec {
 fun person(o:JSONObject)=Person(o.str("user_id"),o.str("display_name"),o.str("role"),o.optBoolean("active"))
 fun project(o:JSONObject)=Project(o.str("slug"),o.str("name"),o.str("description"),listOf(o.str("lead_id")).filter{it.isNotBlank()}+(o.optJSONArray("co_lead_ids")?.strings()?:emptyList()),o.optBoolean("show_on_home",true))
 fun patch(o:JSONObject)=Patch(o.str("id"),o.str("project_slug"),o.str("version"),o.str("title"),o.str("body"),o.str("author_name"),o.str("release_date").ifBlank{o.str("published_at").take(10)})
 fun state(o:JSONObject)=ProjectState(o.str("project_slug"),o.str("version"),o.str("stage"))
 fun task(o:JSONObject)=Task(o.str("id"),o.str("project_slug"),o.str("title"),o.str("description"),o.str("assignee_id"),o.str("status"),o.str("link"))
 fun chat(o:JSONObject)=Chat(o.getLong("id"),o.str("author_id"),o.str("body"),o.str("created_at"))
 fun comment(o:JSONObject)=TaskComment(o.str("author_id"),o.str("body"),o.str("created_at"))
}
internal class NodeforaApi(private val transport:Transport,private val store:SessionStore,private val clock:()->Long={System.currentTimeMillis()/1000}) {
 private var session:Session?=store.load()
 @Synchronized fun hasSession()=session!=null
 private fun set(s:Session){store.save(s);session=s}
 private fun clear(){session=null;store.clear()}
 private fun failure(r:HttpResult):ApiFailure {
  // Do not expose raw server response (may contain privileged diagnostics).
  val message=when(r.code){400->"Сервер отклонил запрос. Проверьте введённые данные.";401->"Неверный логин, пароль или истёкший сеанс.";403->"Недостаточно прав.";404->"Данные недоступны.";409->"Данные уже изменились. Обновите экран.";429->"Слишком много запросов. Попробуйте позже.";in 500..599->"Сервис временно недоступен.";else->"Запрос не выполнен (HTTP "+r.code+")."}
  return ApiFailure(r.code,message)
 }
 private fun ok(r:HttpResult):String { if(r.code !in 200..299)throw failure(r);return r.body }
 private fun refresh(force:Boolean=false):Session {
  val s=session?:throw LoginRequired()
  if(!force && s.expiresAt>clock()+60)return s
  val r=transport.execute("POST","/auth/v1/token?grant_type=refresh_token",null,json("refresh_token" to s.refresh))
  if(r.code in listOf(400,401,403)){clear();throw LoginRequired()}
  val fresh=Session.fromAuth(JSONObject(ok(r)),clock())
  if(fresh.userId!=s.userId){clear();throw LoginRequired()}
  set(fresh);return fresh
 }
 private fun call(method:String,path:String,body:JSONObject?=null,auth:Boolean=true,prefer:String?=null):String {
  val token=if(auth)refresh().access else null
  var r=transport.execute(method,path,token,body,prefer)
  if(auth && r.code==401){val fresh=refresh(true);r=transport.execute(method,path,fresh.access,body,prefer)}
  if(auth && r.code==401){clear();throw LoginRequired()}
  return ok(r)
 }
 private fun esc(s:String)=URLEncoder.encode(s,StandardCharsets.UTF_8.name()).replace("+","%20")
 private fun arr(s:String)=JSONArray(s.ifBlank{"[]"}).objects()
 private fun rows(table:String,select:String,vararg params:Pair<String,String>,auth:Boolean=true):List<JSONObject> {
  val q=(listOf("select" to select)+params).joinToString("&"){esc(it.first)+"="+esc(it.second)}
  return arr(call("GET","/rest/v1/"+table+"?"+q,auth=auth))
 }
 private fun rpc(name:String,body:JSONObject=json(),auth:Boolean=true)=call("POST","/rest/v1/rpc/"+name,body,auth)
 private fun rpcRows(name:String,body:JSONObject=json(),auth:Boolean=true)=arr(rpc(name,body,auth))
 private fun write(table:String,body:JSONObject,path:String=""){call(if(path.isBlank())"POST" else "PATCH","/rest/v1/"+table+path,body,prefer="return=minimal")}
 private fun member():Person {
  val s=refresh()
  val u=JSONObject(call("GET","/auth/v1/user"))
  if(u.str("id")!=s.userId){clear();throw LoginRequired()}
  val p=rows("nodefora_members","user_id,display_name,role,active","user_id" to "eq."+s.userId).firstOrNull()?.let(DataCodec::person)
  if(p==null||!p.active){logout();throw MemberRequired()}
  return p
 }
 @Synchronized fun login(email:String,password:String):Workspace {
  require(email.isNotBlank()&&password.isNotBlank())
  val r=transport.execute("POST","/auth/v1/token?grant_type=password",null,json("email" to email.trim(),"password" to password))
  if(r.code==400||r.code==401)throw ApiFailure(401,"Неверный email или пароль.")
  val s=Session.fromAuth(JSONObject(ok(r)),clock());set(s)
  return workspace(true)
 }
 @Synchronized fun logout():Boolean {
  var revoked=false
  try{ if(session!=null){val r=transport.execute("POST","/auth/v1/logout?scope=local",refresh().access,json());revoked=r.code in 200..299} }catch(_:Exception){}finally{clear()}
  return revoked
 }
 @Synchronized fun workspace(auth:Boolean=hasSession()):Workspace {
  val me=if(auth)member() else null
  val projects=if(auth)rows("nodefora_projects","slug,name,description,lead_id,co_lead_ids,show_on_home","archived_at" to "is.null","order" to "name.asc").map(DataCodec::project) else rpcRows("nodefora_public_catalog",auth=false).map(DataCodec::project)
  val patches=rows("nodefora_patch_notes","id,project_slug,version,title,body,author_name,release_date,published_at","order" to "release_date.desc,publication_order.desc","limit" to "300",auth=auth).map(DataCodec::patch)
  val states=rows("nodefora_project_status","project_slug,version,stage",auth=auth).map(DataCodec::state)
  val tasks=if(auth)rows("nodefora_tasks","id,project_slug,title,description,assignee_id,status,link","order" to "created_at.desc","limit" to "300").map(DataCodec::task)else emptyList()
  val people=if(auth)rows("nodefora_members","user_id,display_name,role,active").map(DataCodec::person)else emptyList()
  val participants=if(auth)rows("nodefora_participants","project_slug,user_id").groupBy({it.str("project_slug")},{it.str("user_id")})else emptyMap()
  val team=rpcRows("nodefora_public_project_team",auth=auth).map{TeamLink(it.str("project_slug"),it.str("display_name"),it.optBoolean("leads_project"))}
  val unread=if(auth)unread()else emptyMap()
  val profile=if(auth)rpcRows("nodefora_my_profile").firstOrNull()?.let{Profile(it.str("display_name"),it.str("bio"))}else null
  return Workspace(me,if(auth)session?.email.orEmpty()else "",projects,patches,states,tasks,people,participants,team,unread,profile)
 }
 @Synchronized fun unread():Map<String,Long> = rpcRows("nodefora_unread_chats").associate{it.str("project_slug") to it.optLong("unread")}
 @Synchronized fun chat(project:String, before:Long?=null):List<Chat> {
  val params=mutableListOf("project_slug" to "eq."+project,"order" to "id.desc","limit" to "100")
  if(before!=null)params.add("id" to "lt."+before)
  return rows("nodefora_chat_messages","id,author_id,body,created_at",*params.toTypedArray()).map(DataCodec::chat).reversed()
 }
 @Synchronized fun markChat(project:String,through:Long){if(through>0)rpc("nodefora_read_chat",json("p_project" to project,"p_through" to through))}
 @Synchronized fun sendChat(project:String,body:String){require(body.trim().length in 1..4000);write("nodefora_chat_messages",json("project_slug" to project,"body" to body.trim()))}
 @Synchronized fun createTask(project:String,title:String,description:String,assignee:String?,status:String="todo"){require(title.trim().length in 1..200 && status in TASK_STATUSES);write("nodefora_tasks",json("project_slug" to project,"title" to title.trim(),"description" to description.trim(),"assignee_id" to assignee,"status" to status))}
 @Synchronized fun taskStatus(id:String,status:String){require(status in TASK_STATUSES);write("nodefora_tasks",json("status" to status),"?id="+esc("eq."+id))}
 @Synchronized fun taskComments(id:String)=rows("nodefora_task_comments","author_id,body,created_at","task_id" to "eq."+id,"order" to "created_at.asc","limit" to "100").map(DataCodec::comment)
 @Synchronized fun addTaskComment(id:String,body:String){require(body.trim().length in 1..4000);write("nodefora_task_comments",json("task_id" to id,"body" to body.trim()))}
 @Synchronized fun patch(project:String,version:String,title:String,body:String,date:String,id:String?=null){
  require(version.trim().length in 1..40&&title.trim().length in 1..160&&body.trim().length in 1..12000)
  java.time.LocalDate.parse(date)
  if(id==null)write("nodefora_patch_notes",json("project_slug" to project,"version" to version.trim(),"title" to title.trim(),"body" to body.trim(),"release_date" to date))
  else rpc("nodefora_edit_patch_note",json("p_id" to id,"p_version" to version.trim(),"p_title" to title.trim(),"p_body" to body.trim(),"p_date" to date))
 }
 @Synchronized fun deletePatch(id:String){rpc("nodefora_delete_patch_note",json("p_id" to id))}
 @Synchronized fun projectStatus(slug:String,version:String,stage:String){require(version.trim().length in 1..40 && stage.trim().length in 1..160);rpc("nodefora_set_project_status",json("p_project" to slug,"p_version" to version.trim(),"p_stage" to stage.trim()))}
 @Synchronized fun saveProfile(name:String,bio:String){require(name.trim().length in 1..100 && bio.length<=4000);rpc("nodefora_update_my_profile",json("p_name" to name.trim(),"p_bio" to bio.trim()))}
}
