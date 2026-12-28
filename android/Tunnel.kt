package studio.director.mobile

import computer.iroh.*
import java.net.*
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

// One pinned destination, one authenticated QUIC session, one stream per TLS socket.
class Tunnel(private val pc:String, private val seed:ByteArray, private val lab:Boolean) : AutoCloseable {
    private val relay="https://usw1-1.relay.n0.iroh.link./"
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.IO)
    private val lock=Mutex()
    private val sockets=ConcurrentHashMap.newKeySet<Socket>()
    private val server=ServerSocket(0,12,InetAddress.getByName("127.0.0.1"))
    private var endpoint:Endpoint?=null
    private var current:Connection?=null
    fun port()=server.localPort
    init {
        scope.launch {
            while(isActive){
                val s=try{server.accept()}catch(_:Exception){break}
                if(sockets.size>=16||!isActive){s.close();continue}
                sockets.add(s)
                launch(start=CoroutineStart.UNDISPATCHED){
                    try{ s.tcpNoDelay=true; forward(s) }
                    catch(_:Exception){}catch(_:LinkageError){}
                    finally{sockets.remove(s);s.close()}
                }
            }
        }
    }
    private suspend fun stream(): BiStream = lock.withLock {
        withTimeout(17000){
            val ep=endpoint ?: EndpointBuilder().let { b ->
                b.applyMinimal();b.secretKey(seed)
                if(lab){b.relayMode(RelayMode.disabled());b.bindAddr("127.0.0.1:0");b.bindAddr("[::1]:0")}
                else b.relayMode(RelayMode.customFromUrls(listOf(relay)))
                b.bind().also{endpoint=it}
            }
            val c=current?.takeIf{it.closeReason()==null} ?: run {
                val dest=EndpointAddr(EndpointId.fromString(pc),if(lab)null else relay,if(lab)listOf("127.0.0.1:47863") else emptyList())
                ep.connect(dest,"studio/director/1".toByteArray()).also{current=it}
            }
            c.openBi()
        }
    }
    private suspend fun forward(socket:Socket)=coroutineScope {
        val bi=stream(); val tx=bi.send();val rx=bi.recv()
        val input=socket.getInputStream();val output=socket.getOutputStream()
        val up=launch {
            val buf=ByteArray(65536)
            try{
                while(isActive){val n=input.read(buf);if(n<0)break;tx.writeAll(if(n==buf.size)buf else buf.copyOf(n))}
                tx.finish()
            }finally{socket.close()}
        }
        try{
            while(isActive){val data=rx.read(65536u);if(data.isEmpty())break;output.write(data)}
        }finally{socket.close();up.cancel()}
    }
    override fun close(){
        scope.cancel();server.close();sockets.forEach{it.close()}
        CoroutineScope(Dispatchers.IO).launch {
            lock.withLock {
                try{current?.close(0L,byteArrayOf());endpoint?.shutdown()}catch(_:Exception){}finally{seed.fill(0)}
            }
        }
    }
}
